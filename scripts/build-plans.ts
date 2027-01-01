// Builds src/data/plans.json from research/plans/, and the trimmed
// chart-benchmarks.json from the imported leaderboards.

import { Clock, Effect, Schema, Console } from "effect";
import { AA_EVAL_IDS } from "../src/domain/enums.ts";
import type { AaEvalId } from "../src/domain/eval-units.ts";
import { evalPoints, frontierCodePoints } from "../src/domain/leaderboards.ts";
import {
	type AaEvalsDataset,
	AaEvalsDatasetSchema,
	type BenchmarkDataset,
	BenchmarkDatasetSchema,
	type CatalogPoint,
	ChartDataSchema,
	type FrontierCodeDataset,
	FrontierCodeDatasetSchema,
	Plans,
} from "../src/domain/model.ts";
import { loadCatalogByFamily } from "./catalog-by-family.ts";
import { readJsonFile, TextFiles } from "./effects/files.ts";
import { describeEndingSoon, endingSoon } from "./offer-expiry.ts";
import { buildPlans, ResearchPlanSchema } from "./plan-builder.ts";
import { PLAN_FAMILIES } from "./plan-families.ts";
import { dropStaleRows } from "./prior-evals.ts";

const ROOT = new URL("..", import.meta.url);

/** Every researched plan, from one file per vendor, in file-name order. */
const readResearch = Effect.gen(function* () {
	const files = yield* TextFiles;
	const dir = new URL("research/plans/", ROOT);
	const names = (yield* files.list(dir))
		.map((entry) => entry.name)
		.filter((name) => name.endsWith(".json"))
		.toSorted();
	const rows = yield* Effect.forEach(
		names,
		(name) =>
			readJsonFile(Schema.Array(ResearchPlanSchema), new URL(name, dir)),
		{ concurrency: 4 },
	);
	return rows.flat();
});

/** The day a build runs on, as an ISO date. */
const readToday = Clock.currentTimeMillis.pipe(
	Effect.map((millis) => new Date(millis).toISOString().slice(0, 10)),
);

/** The shipped offers and promotions that end soon, read from research/plans/
 * and the plans.json build-plans last wrote. */
export const readEndingSoon = Effect.gen(function* () {
	const { research, plans, day } = yield* Effect.all({
		research: readResearch,
		plans: readJsonFile(Plans, new URL("src/data/plans.json", ROOT)),
		day: readToday,
	});
	return endingSoon(research, plans, day);
});

// Filter out uncovered rows before resolving them against the catalog.
export const chartData = Effect.fnUntraced(function* ({
	plans,
	dataset,
	frontierCode,
	aaEvals,
	catalog,
}: {
	plans: readonly Pick<(typeof Plans.Type)[number], "families">[];
	dataset: BenchmarkDataset;
	frontierCode: FrontierCodeDataset;
	aaEvals: AaEvalsDataset;
	catalog: ReadonlyMap<string, readonly CatalogPoint[]>;
}) {
	const { models } = dataset;
	const covered = new Set<string>(plans.flatMap((p) => p.families));
	function onPlans<T extends { family: string }>(points: readonly T[]) {
		return points.filter((m) => covered.has(m.family));
	}
	// A failed eval import leaves the old file beside a newer catalog.
	const current = yield* dropStaleRows(onPlans(aaEvals.rows), catalog);
	for (const warning of current.warnings) yield* Console.warn(warning);
	const evalBoard = Effect.fnUntraced(function* (evalSlug: AaEvalId) {
		return {
			fetchedAt: aaEvals.fetchedAt,
			models: yield* evalPoints(current.rows, models, evalSlug),
		};
	});
	const evalBoards = Object.fromEntries(
		yield* Effect.forEach(AA_EVAL_IDS, (id) =>
			evalBoard(id).pipe(Effect.map((board) => [id, board] as const)),
		),
	);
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

const readInputs = Effect.gen(function* () {
	const data = new URL("src/data/", ROOT);
	return yield* Effect.all(
		{
			research: readResearch,
			dataset: readJsonFile(
				BenchmarkDatasetSchema,
				new URL("benchmarks.json", data),
			),
			frontierCode: readJsonFile(
				FrontierCodeDatasetSchema,
				new URL("frontiercode.json", data),
			),
			aaEvals: readJsonFile(
				AaEvalsDatasetSchema,
				new URL("aa-evals.json", data),
			),
			catalog: loadCatalogByFamily(ROOT),
		},
		{ concurrency: 5 },
	);
});

const writeOutputs = Effect.fnUntraced(function* (
	plans: typeof Plans.Type,
	chart: typeof ChartDataSchema.Type,
) {
	const files = yield* TextFiles;
	const data = new URL("src/data/", ROOT);
	yield* files.write(
		new URL("plans.json", data),
		`${JSON.stringify(plans, null, 2)}\n`,
	);
	yield* files.write(
		new URL("chart-benchmarks.json", data),
		`${JSON.stringify(chart)}\n`,
	);
});

/** Reads research/plans/ and the imported datasets, then writes plans.json
 * and chart-benchmarks.json to src/data/. */
export const main = Effect.gen(function* () {
	const { research, dataset, frontierCode, aaEvals, catalog } =
		yield* readInputs;
	const today = yield* readToday;
	const plans = yield* buildPlans({
		research,
		entries: PLAN_FAMILIES,
		models: dataset.models,
		today,
	});
	const chart = yield* Schema.decodeUnknownEffect(ChartDataSchema)(
		yield* chartData({ plans, dataset, frontierCode, aaEvals, catalog }),
	);
	yield* writeOutputs(plans, chart);
	const counts = Object.entries(chart.leaderboards).map(
		([id, board]) => `${board.models.length} ${id}`,
	);
	yield* Console.log(
		`Wrote ${plans.length} plans and ${counts.join(", ")} chart benchmark points`,
	);
	for (const offer of endingSoon(research, plans, today))
		yield* Console.warn(`Ending soon: ${describeEndingSoon(offer)}`);
});
