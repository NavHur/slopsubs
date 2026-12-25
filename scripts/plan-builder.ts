// Builds the plan rows plans.json ships: each researched plan joined with its
// plan entry, its cap resolved at list prices, and every build-time invariant.

import { Effect, Schema } from "effect";
import { EFFORTS } from "../src/domain/enums.ts";
import {
	AllowanceKind,
	type BenchmarkPoint,
	Plans,
	type Promotion,
} from "../src/domain/model.ts";
import { priceFor } from "../src/domain/pricing.ts";
import { IsoDate, UrlString } from "../src/domain/wire-schemas.ts";
import { type CapSource, type ResolvedCap, resolveCap } from "./cap-source.ts";
import type { ListRates, TokenRates } from "./list-price.ts";
import { PlanDataError } from "./plan-data-error.ts";
import type { PlanEntry } from "./plan-families.ts";

export const ResearchPlanSchema = Schema.Struct({
	vendor: Schema.String,
	planId: Schema.String,
	label: Schema.String,
	monthlyPriceUsd: Schema.Finite,
	harnesses: Schema.mutable(Schema.Array(Schema.String)),
	limits: Schema.String,
	allowanceKind: AllowanceKind,
	/** Only plans on sale ship; the others stay in research with the reason. */
	availability: Schema.Literals(["on-sale", "closed", "discontinued"]),
	thirdPartyHarnessAllowed: Schema.Union([
		Schema.Boolean,
		Schema.Literal("unclear"),
	]),
	sources: Schema.NonEmptyArray(
		Schema.Struct({ url: UrlString, accessed: Schema.String }),
	),
	confidence: Schema.Literals(["primary", "secondary", "unverified"]),
	/** Research only: the last day a limited-time offer sells. The build fails
	 * after it, so a plan that stopped selling cannot ship. */
	offerEndsOn: Schema.optionalKey(IsoDate),
});

export type ResearchPlan = typeof ResearchPlanSchema.Type;

/** What a plan is built against: list prices, and the day it is built on,
 * as an ISO date. */
export type BuildContext = { listRates: ListRates; today: string };

/**
 * One shipped plan row: the research row joined with its entry, its cap
 * resolved from the entry's one cap source. Fails with PlanDataError when the
 * plan's offer or a promotion has ended, its credit and research row disagree,
 * or its figure cites a page the research row does not list.
 */
export const buildPlan = Effect.fnUntraced(function* (
	row: ResearchPlan,
	entry: PlanEntry,
	{ listRates, today }: BuildContext,
) {
	yield* checkOffer(row, today);
	yield* checkEffortFloors(row.planId, entry);
	yield* requireSourcedCredit(row, entry.cap);
	const label = entry.shortLabel ?? row.label;
	const cap = yield* resolveCap(
		entry.cap,
		{ label, monthlyPriceUsd: row.monthlyPriceUsd, families: entry.families },
		listRates,
	);
	for (const { url, figure } of cap.cites)
		yield* requireCited(row, url, figure);
	const promotionByFamily = yield* promotionsOf(row, entry, cap);
	yield* checkPromotions(row.planId, promotionByFamily, today);
	return planRow(row, entry, label, { ...cap, promotionByFamily });
});

/** The plan's usage promotion on the families it covers, else its cap's promotions. */
const promotionsOf = Effect.fnUntraced(function* (
	row: ResearchPlan,
	entry: PlanEntry,
	cap: ResolvedCap,
) {
	const { usagePromotion } = entry;
	if (!usagePromotion) return cap.promotionByFamily;
	if (Object.keys(cap.promotionByFamily).length)
		yield* new PlanDataError({
			message: `${row.planId}: usage promotion overlaps a cap promotion`,
		});
	yield* requireCited(row, usagePromotion.url, "usage promotion");
	const covered = entry.usagePromotionFamilies ?? entry.families;
	const unlisted = covered.filter((f) => !entry.families.includes(f));
	if (unlisted.length)
		yield* new PlanDataError({
			message: `${row.planId}: usage promotion for unlisted ${unlisted.join(", ")}`,
		});
	return Object.fromEntries(covered.map((f) => [f, usagePromotion]));
});

const checkEffortFloors = Effect.fnUntraced(function* (
	planId: string,
	entry: PlanEntry,
) {
	for (const [family, min] of Object.entries(entry.minEffortByFamily ?? {})) {
		if (!entry.families.includes(family))
			yield* new PlanDataError({
				message: `${planId}: minimum effort for unlisted family ${family}`,
			});
		const max = entry.maxEffortByFamily?.[family];
		if (max !== undefined && EFFORTS.indexOf(min) > EFFORTS.indexOf(max))
			yield* new PlanDataError({
				message: `${planId}: ${family} minimum effort ${min} exceeds maximum ${max}`,
			});
	}
});

function planRow(
	row: ResearchPlan,
	entry: PlanEntry,
	label: string,
	cap: ResolvedCap,
) {
	return {
		id: row.planId,
		vendor: entry.vendor,
		lab: entry.lab,
		label,
		monthlyPriceUsd: row.monthlyPriceUsd,
		harnesses: row.harnesses,
		families: entry.families,
		limits: row.limits,
		allowanceKind: row.allowanceKind,
		includedApiCreditUsd: entry.includedApiCreditUsd ?? 0,
		thirdPartyHarnessAllowed: row.thirdPartyHarnessAllowed,
		confidence: row.confidence,
		sourceUrl: row.sources[0].url,
		reportedCap: cap.reportedCap,
		publishedAllowance: cap.publishedAllowance,
		weeklyShareByFamily: entry.weeklyShareByFamily ?? {},
		...(entry.minEffortByFamily && {
			minEffortByFamily: entry.minEffortByFamily,
		}),
		maxEffortByFamily: entry.maxEffortByFamily ?? {},
		promotionByFamily: cap.promotionByFamily,
	};
}

/**
 * Every plan `entries` names, in research order, priced from the benchmark
 * catalog `models` and decoded as plans.json ships them. Fails when an entry
 * has no research row, its row is off sale, or it lists a family the catalog
 * does not benchmark.
 */
export const buildPlans = Effect.fnUntraced(function* ({
	research,
	entries,
	models,
	today,
}: {
	research: readonly ResearchPlan[];
	entries: Readonly<Record<string, PlanEntry>>;
	models: readonly BenchmarkPoint[];
	today: string;
}) {
	const shipped = research.filter((row) => row.planId in entries);
	yield* checkResearch(research, shipped, entries);
	const benchmarked = new Set<string>(models.map((m) => m.family));
	const context = { listRates: catalogRates(models), today };
	const rows = yield* Effect.forEach(
		shipped,
		Effect.fnUntraced(function* (row) {
			const entry = entries[row.planId];
			yield* requireBenchmarked(row.planId, entry.families, benchmarked);
			return yield* buildPlan(row, entry, context);
		}),
	);
	return yield* Schema.decodeUnknownEffect(Plans)(rows);
});

const checkResearch = Effect.fnUntraced(function* (
	research: readonly ResearchPlan[],
	shipped: readonly ResearchPlan[],
	entries: Readonly<Record<string, PlanEntry>>,
) {
	const missing = Object.keys(entries).filter(
		(id) => !research.some((row) => row.planId === id),
	);
	if (missing.length)
		yield* new PlanDataError({
			message: `Plans not in research: ${missing.join(", ")}`,
		});
	const offSale = shipped.filter((row) => row.availability !== "on-sale");
	if (offSale.length)
		yield* new PlanDataError({
			message: `Plans no longer on sale can't ship: ${offSale.map((row) => `${row.planId} (${row.availability})`).join(", ")}`,
		});
});

const requireBenchmarked = Effect.fnUntraced(function* (
	planId: string,
	families: readonly string[],
	benchmarked: ReadonlySet<string>,
) {
	const unknown = families.filter((family) => !benchmarked.has(family));
	if (unknown.length)
		yield* new PlanDataError({
			message: `${planId}: unbenchmarked ${unknown.join(", ")}`,
		});
});

/** Each family's list [input, output] $/MTok, from the benchmark catalog. */
function catalogRates(models: readonly BenchmarkPoint[]): ListRates {
	return (family) =>
		Effect.fromResult(priceFor(family, models)).pipe(
			Effect.map((price): TokenRates => [
				price.inputPerMTokUsd,
				price.outputPerMTokUsd,
			]),
			Effect.mapError(
				(cause) =>
					new PlanDataError({
						message: `${family}: no list price to value its allowance at`,
						cause,
					}),
			),
		);
}

/** A limited-time plan stops shipping once its offer has ended. */
const checkOffer = Effect.fnUntraced(function* (
	{ planId, offerEndsOn }: ResearchPlan,
	today: string,
) {
	if (offerEndsOn !== undefined && offerEndsOn < today)
		yield* new PlanDataError({
			message: `${planId}: the offer ended on ${offerEndsOn}; delete the plan from research/plans/ and its entry in plan-families.ts, then rebuild.`,
		});
});

/** A plan's value counts its promotions only while they run. */
const checkPromotions = Effect.fnUntraced(function* (
	planId: string,
	promotionByFamily: Readonly<Record<string, Promotion>>,
	today: string,
) {
	for (const [family, promotion] of Object.entries(promotionByFamily))
		if (promotion.endsOn < today)
			yield* new PlanDataError({
				message: `${planId}: the ${family} promotion ended on ${promotion.endsOn}; delete it and rebuild the plans.`,
			});
});

/** A plan has a credit exactly when its research row says credit. */
const requireSourcedCredit = Effect.fnUntraced(function* (
	row: ResearchPlan,
	source: CapSource,
) {
	const hasCredit = source.kind === "credit";
	if (hasCredit && row.allowanceKind !== "credit")
		yield* new PlanDataError({
			message: `${row.planId}: it has a credit, but its research row says ${row.allowanceKind}`,
		});
	if (!hasCredit && row.allowanceKind === "credit")
		yield* new PlanDataError({
			message: `${row.planId}: a credit plan needs its sourced credit`,
		});
});

/** Refuses a figure whose page the plan's research row does not list. */
const requireCited = Effect.fnUntraced(function* (
	row: ResearchPlan,
	url: string,
	figure: string,
) {
	if (!row.sources.some((source) => source.url === url))
		yield* new PlanDataError({
			message: `${row.planId}: its ${figure} figure cites ${url}, which its research row does not list`,
		});
});
