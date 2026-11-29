// Builds src/data/plans.json from research/plans/, and the trimmed
// chart-benchmarks.json from the imported leaderboards.

import { Clock, Effect, Schema } from "effect";
import { AA_EVAL_IDS } from "../src/domain/enums.ts";
import type { AaEvalId } from "../src/domain/eval-units.ts";
import { evalPoints, frontierCodePoints } from "../src/domain/leaderboards.ts";
import {
	AaEvalsDataset,
	AllowanceKind,
	BenchmarkDataset,
	type BenchmarkPoint,
	ChartData,
	FrontierCodeDataset,
	Plans,
} from "../src/domain/model.ts";
import { IsoDate, UrlString } from "../src/domain/wire-schemas.ts";
import { type CapSource, resolveCap } from "./cap-source.ts";
import { readJsonFile, TextFiles } from "./effects/files.ts";
import type { ListRates, TokenRates } from "./list-price.ts";
import { PLAN_FAMILIES } from "./plan-families.ts";
import { checkOffers, PlanDataError } from "./plan-offers.ts";

const ROOT = new URL("..", import.meta.url);

const ResearchPlan = Schema.Struct({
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

type ResearchPlan = typeof ResearchPlan.Type;

/** Every researched plan, from one file per vendor, in file-name order. */
const readResearch = Effect.gen(function* () {
	const files = yield* TextFiles;
	const dir = new URL("research/plans/", ROOT);
	const names = (yield* files.list(dir))
		.map((entry) => entry.name)
		.filter((name) => name.endsWith(".json"))
		.sort();
	const rows = yield* Effect.forEach(
		names,
		(name) => readJsonFile(Schema.Array(ResearchPlan), new URL(name, dir)),
		{ concurrency: 4 },
	);
	return rows.flat();
});

const checkResearch = Effect.fnUntraced(function* (
	research: readonly ResearchPlan[],
) {
	const missing = Object.keys(PLAN_FAMILIES).filter(
		(id) => !research.some((p) => p.planId === id),
	);
	if (missing.length)
		return yield* new PlanDataError({
			message: `Plans not in research: ${missing.join(", ")}`,
		});
	const offSale = research.filter(
		(p) => p.planId in PLAN_FAMILIES && p.availability !== "on-sale",
	);
	if (offSale.length)
		return yield* new PlanDataError({
			message: `Plans no longer on sale can't ship: ${offSale.map((p) => `${p.planId} (${p.availability})`).join(", ")}`,
		});
});

/** The family's list [input, output] $/MTok, from the benchmark catalog. */
const listRates = Effect.fnUntraced(function* (
	models: readonly BenchmarkPoint[],
	family: string,
) {
	const list = models.find(
		(m) => m.family === family && m.inputPricePerMTokUsd !== null,
	);
	if (!list?.inputPricePerMTokUsd || !list.outputPricePerMTokUsd)
		return yield* new PlanDataError({
			message: `${family}: no list price to value its allowance at`,
		});
	return [
		list.inputPricePerMTokUsd,
		list.outputPricePerMTokUsd,
	] satisfies TokenRates;
});

/** A plan has a credit exactly when its research row says credit. */
const requireSourcedCredit = Effect.fnUntraced(function* (
	p: ResearchPlan,
	source: CapSource,
) {
	const hasCredit = source.kind === "credit";
	if (hasCredit && p.allowanceKind !== "credit")
		return yield* new PlanDataError({
			message: `${p.planId}: it has a credit, but its research row says ${p.allowanceKind}`,
		});
	if (!hasCredit && p.allowanceKind === "credit")
		return yield* new PlanDataError({
			message: `${p.planId}: a credit plan needs its sourced credit`,
		});
});

/** Refuses a figure whose page the plan's research row does not list. */
const requireCited = Effect.fnUntraced(function* (
	p: ResearchPlan,
	url: string,
	figure: string,
) {
	if (!p.sources.some((source) => source.url === url))
		return yield* new PlanDataError({
			message: `${p.planId}: its ${figure} figure cites ${url}, which its research row does not list`,
		});
});

const planRows = Effect.fnUntraced(function* (
	research: readonly ResearchPlan[],
	models: readonly BenchmarkPoint[],
) {
	yield* checkResearch(research);
	const benchmarked = new Set<string>(models.map((m) => m.family));
	const rates: ListRates = (family) => listRates(models, family);
	return yield* Effect.forEach(
		research.filter((p) => p.planId in PLAN_FAMILIES),
		Effect.fnUntraced(function* (p) {
			const entry = PLAN_FAMILIES[p.planId];
			const {
				lab,
				vendor,
				families,
				includedApiCreditUsd = 0,
				weeklyShareByFamily = {},
				maxEffortByFamily = {},
			} = entry;
			const unknown = families.filter((f) => !benchmarked.has(f));
			if (unknown.length)
				return yield* new PlanDataError({
					message: `${p.planId}: unbenchmarked ${unknown.join(", ")}`,
				});
			const label = entry.shortLabel ?? p.label;
			yield* requireSourcedCredit(p, entry.cap);
			const cap = yield* resolveCap(
				entry.cap,
				{ label, monthlyPriceUsd: p.monthlyPriceUsd, families },
				rates,
			);
			if (cap.cites) yield* requireCited(p, cap.cites.url, cap.cites.figure);
			return {
				id: p.planId,
				vendor,
				lab,
				label,
				monthlyPriceUsd: p.monthlyPriceUsd,
				harnesses: p.harnesses,
				families,
				limits: p.limits,
				allowanceKind: p.allowanceKind,
				includedApiCreditUsd,
				thirdPartyHarnessAllowed: p.thirdPartyHarnessAllowed,
				confidence: p.confidence,
				sourceUrl: p.sources[0].url,
				reportedCap: cap.reportedCap,
				publishedAllowance: cap.publishedAllowance,
				weeklyShareByFamily,
				maxEffortByFamily,
				promotionByFamily: cap.promotionByFamily,
			};
		}),
	);
});

/** A plan's value counts its promotions only while they run. */
const checkPromotions = Effect.fnUntraced(function* (
	plans: typeof Plans.Type,
	today: string,
) {
	for (const plan of plans)
		for (const [family, promotion] of Object.entries(plan.promotionByFamily))
			if (promotion.endsOn < today)
				return yield* new PlanDataError({
					message: `${plan.id}: the ${family} promotion ended on ${promotion.endsOn}; delete it and rebuild the plans.`,
				});
});

// Filter out uncovered rows before resolving them against the catalog.
const chartData = Effect.fnUntraced(function* ({
	plans,
	dataset,
	frontierCode,
	aaEvals,
}: {
	plans: typeof Plans.Type;
	dataset: BenchmarkDataset;
	frontierCode: FrontierCodeDataset;
	aaEvals: AaEvalsDataset;
}) {
	const { models } = dataset;
	const covered = new Set<string>(plans.flatMap((p) => p.families));
	const onPlans = <T extends { family: string }>(points: readonly T[]) =>
		points.filter((m) => covered.has(m.family));
	const evalBoard = Effect.fnUntraced(function* (evalSlug: AaEvalId) {
		return {
			fetchedAt: aaEvals.fetchedAt,
			models: yield* evalPoints(onPlans(aaEvals.rows), models, evalSlug),
		};
	});
	const evalBoards = Object.fromEntries(
		yield* Effect.forEach(AA_EVAL_IDS, (id) =>
			evalBoard(id).pipe(Effect.map((board) => [id, board] as const)),
		),
	) as Record<AaEvalId, Effect.Success<ReturnType<typeof evalBoard>>>;
	return {
		frontier: dataset.frontier,
		leaderboards: {
			intelligence: { fetchedAt: dataset.fetchedAt, models: onPlans(models) },
			frontiercode: {
				fetchedAt: frontierCode.fetchedAt,
				models: yield* frontierCodePoints(onPlans(frontierCode.rows), models),
			},
			...evalBoards,
		},
	};
});

const main = Effect.gen(function* () {
	const files = yield* TextFiles;
	const data = new URL("src/data/", ROOT);
	const { research, dataset, frontierCode, aaEvals } = yield* Effect.all(
		{
			research: readResearch,
			dataset: readJsonFile(BenchmarkDataset, new URL("benchmarks.json", data)),
			frontierCode: readJsonFile(
				FrontierCodeDataset,
				new URL("frontiercode.json", data),
			),
			aaEvals: readJsonFile(AaEvalsDataset, new URL("aa-evals.json", data)),
		},
		{ concurrency: 4 },
	);

	const plans = yield* Schema.decodeUnknownEffect(Plans)(
		yield* planRows(research, dataset.models),
	);
	const today = new Date(yield* Clock.currentTimeMillis)
		.toISOString()
		.slice(0, 10);
	yield* checkPromotions(plans, today);
	yield* checkOffers(research, today);
	const chart = yield* Schema.decodeUnknownEffect(ChartData)(
		yield* chartData({ plans, dataset, frontierCode, aaEvals }),
	);

	yield* files.write(
		new URL("plans.json", data),
		`${JSON.stringify(plans, null, 2)}\n`,
	);
	yield* files.write(
		new URL("chart-benchmarks.json", data),
		`${JSON.stringify(chart)}\n`,
	);
	const counts = Object.entries(chart.leaderboards).map(
		([id, board]) => `${board.models.length} ${id}`,
	);
	console.log(
		`Wrote ${plans.length} plans and ${counts.join(", ")} chart benchmark points`,
	);
});

await Effect.runPromise(main.pipe(Effect.provide(TextFiles.layer)));
