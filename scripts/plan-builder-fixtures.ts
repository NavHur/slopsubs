// The research rows and entries the plan-builder tests build from.

import { Effect, Schema } from "effect";
import { FamilyIdSchema } from "../src/domain/model.ts";
import type { CapSource } from "./cap-source.ts";
import type { CreditPlan } from "./credit-plans.ts";
import type { TokenRates } from "./list-price.ts";
import {
	buildPlan as buildPlanEffect,
	type ResearchPlan,
} from "./plan-builder.ts";
import { PlanDataError } from "./plan-data-error.ts";
import type { PlanEntry } from "./plan-families.ts";

export const WEEKS_PER_MONTH = 52 / 12;
export const SOURCE = "https://example.com/plan";
export const TODAY = "2026-11-20";
export const alpha = Schema.decodeSync(FamilyIdSchema)("alpha");

// Alpha blends to $4 a MTok at list, beta to $8.
const LIST = new Map<string, TokenRates>([
	["alpha", [2, 10]],
	["beta", [4, 20]],
]);
function listRates(family: string) {
	const rates = LIST.get(family);
	return rates
		? Effect.succeed(rates)
		: Effect.fail(new PlanDataError({ message: `${family}: unlisted` }));
}

export function researchRow(over: Partial<ResearchPlan> = {}): ResearchPlan {
	return {
		vendor: "Vendor",
		planId: "plan",
		label: "Plan",
		monthlyPriceUsd: 20,
		harnesses: ["Vendor CLI"],
		limits: "a weekly cap",
		allowanceKind: "rate-window",
		availability: "on-sale",
		thirdPartyHarnessAllowed: true,
		sources: [{ url: SOURCE, accessed: "2026-11-01" }],
		confidence: "primary",
		...over,
	};
}

export function planEntry(
	cap: CapSource,
	over: Partial<Omit<PlanEntry, "cap">> = {},
): PlanEntry {
	return { lab: "lab", vendor: "Vendor", families: ["alpha"], cap, ...over };
}

export function build(row: ResearchPlan, entry: PlanEntry, today = TODAY) {
	return Effect.runSync(buildPlanEffect(row, entry, { listRates, today }));
}

export function promotion(endsOn: string) {
	return {
		summary: "beta at half price",
		endsOn,
		url: SOURCE,
	};
}

export function creditPlan(over: Partial<CreditPlan> = {}): CreditPlan {
	return {
		monthlyCredit: 30,
		unit: "usd",
		rates: {},
		promos: { beta: { rates: [2, 10], promotion: promotion("2026-11-30") } },
		url: SOURCE,
		basis: (priceUsd) => `$30 of usage for $${priceUsd}`,
		...over,
	};
}
export const creditRow = researchRow({ allowanceKind: "credit" });
