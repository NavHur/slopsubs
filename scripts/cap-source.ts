// Where a plan's usage cap comes from: each plan entry declares exactly one
// cap source, and resolveCap turns it into the figures plans.json ships.

import { Effect } from "effect";
import type {
	Promotion,
	PublishedAllowance,
	ReportedCap,
} from "../src/domain/model.ts";
import {
	type CreditPlan,
	creditAllowance,
	creditPromotions,
} from "./credit-plans.ts";
import { type GoPricing, type GoTier, goPlan } from "./go-plans.ts";
import type { ListRates } from "./list-price.ts";
import { PlanDataError } from "./plan-data-error.ts";
import { multipleCap, type ReportedMultiple } from "./reported-multiples.ts";
import { type KnownTier, scaledCap } from "./tier-ladder.ts";
import {
	type WeeklyCreditPlan,
	weeklyCreditCap,
} from "./weekly-credit-caps.ts";

/**
 * One plan's cap source:
 * - `credit`: a monthly credit the vendor publishes, valued at list price.
 * - `go`: OpenCode Go's published per-model usage for one tier.
 * - `multiple`: someone's reported multiple of the plan's price.
 * - `weekly-credits`: a weekly credit quota at the vendor's credit rates.
 * - `ladder`: a measured sibling tier, scaled by the vendor's tier multiples.
 * - `unmeasured`: no figure yet, so the plan charts no plan lines.
 */
export type CapSource =
	| { kind: "credit"; credit: CreditPlan }
	| { kind: "go"; pricing: GoPricing; tier: GoTier }
	| { kind: "multiple"; reported: ReportedMultiple }
	| { kind: "weekly-credits"; plan: WeeklyCreditPlan }
	| { kind: "ladder"; known: KnownTier; times: number }
	| { kind: "unmeasured" };

export function credit(plan: CreditPlan): CapSource {
	return {
		kind: "credit",
		credit: plan,
	};
}
export function goTier(pricing: GoPricing, tier: GoTier): CapSource {
	return {
		kind: "go",
		pricing,
		tier,
	};
}
export function reportedMultiple(multiple: ReportedMultiple): CapSource {
	return {
		kind: "multiple",
		reported: multiple,
	};
}
export function weeklyCredits(plan: WeeklyCreditPlan): CapSource {
	return {
		kind: "weekly-credits",
		plan,
	};
}
/** A tier `times` the base tier `known` counts its multiple from. */
export function tierLadder(known: KnownTier, times: number): CapSource {
	return {
		kind: "ladder",
		known,
		times,
	};
}
export const UNMEASURED: CapSource = { kind: "unmeasured" };

/** The plan a cap is resolved for. */
export type CappedPlan = {
	label: string;
	monthlyPriceUsd: number;
	families: readonly string[];
};

/** Cap figures and the sources the research row must list. */
export type ResolvedCap = {
	reportedCap: ReportedCap | null;
	publishedAllowance: PublishedAllowance | null;
	promotionByFamily: Record<string, Promotion>;
	cites: readonly { url: string; figure: string }[];
};

const NO_CAP: ResolvedCap = {
	reportedCap: null,
	publishedAllowance: null,
	promotionByFamily: {},
	cites: [],
};

function reported(reportedCap: ReportedCap): ResolvedCap {
	return {
		...NO_CAP,
		reportedCap,
	};
}

/** The figures a plan's cap source gives it, valued at `listRates`. */
export const resolveCap = Effect.fnUntraced(function* (
	source: CapSource,
	plan: CappedPlan,
	listRates: ListRates,
) {
	const { families } = plan;
	switch (source.kind) {
		case "credit":
			return yield* creditCap(source.credit, plan, listRates);
		case "go":
			return yield* goCap(source.pricing, source.tier, plan, listRates);
		case "multiple": {
			for (const family of Object.keys(source.reported.boostByFamily ?? {}))
				if (!families.includes(family))
					yield* new PlanDataError({
						message: `${plan.label} has a boost for ${family} but does not serve it.`,
					});
			const cap = multipleCap(source.reported, plan.monthlyPriceUsd, families);
			return {
				...reported(cap),
				cites: [
					{ url: cap.url, figure: "reported multiple" },
					...Object.entries(cap.boostByFamily ?? {}).map(([family, boost]) => ({
						url: boost.url,
						figure: `${family} boost`,
					})),
				],
			};
		}
		case "weekly-credits":
			return {
				...reported(yield* weeklyCreditCap(source.plan, families, listRates)),
				cites: [{ url: source.plan.url, figure: "weekly credits" }],
			};
		case "ladder":
			return reported(
				yield* scaledCap(
					source.known,
					{ ...plan, times: source.times },
					families,
				),
			);
		case "unmeasured":
			return NO_CAP;
		default:
			return source satisfies never;
	}
});

const creditCap = Effect.fnUntraced(function* (
	plan: CreditPlan,
	{ monthlyPriceUsd, families }: CappedPlan,
	listRates: ListRates,
) {
	return {
		...NO_CAP,
		publishedAllowance: yield* creditAllowance(
			plan,
			monthlyPriceUsd,
			families,
			listRates,
		),
		promotionByFamily: creditPromotions(plan, families),
		cites: [{ url: plan.url, figure: "credit" }],
	} satisfies ResolvedCap;
});

const goCap = Effect.fnUntraced(function* (
	pricing: GoPricing,
	tier: GoTier,
	{ families }: CappedPlan,
	listRates: ListRates,
) {
	const go = yield* goPlan(pricing, tier, families, listRates);
	return {
		...NO_CAP,
		publishedAllowance: {
			apiUsdPerMonthByFamily: go.apiUsdPerMonthByFamily,
			url: pricing.url,
			basis:
				"OpenCode's published monthly usage for each model, at list prices, with current promos",
		},
		promotionByFamily: go.promotionByFamily,
	} satisfies ResolvedCap;
});
