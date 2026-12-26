// Imports AA's per-eval Intelligence Index scores and task figures into
// src/data/aa-evals.json; a figure AA stops publishing keeps its prior value.

import { Clock, Effect, Layer, Schema, Console } from "effect";
import { FetchHttpClient } from "effect/http";
import { AA_EVAL_INDEX } from "../src/domain/aa-eval-index.ts";
import type { Skips } from "../src/domain/aa-evals.ts";
import {
	importAaEvals,
	type CarryReport,
} from "../src/domain/aa-task-figures.ts";
import { AA_EVAL_IDS } from "../src/domain/enums.ts";
import { AaEvalsDatasetSchema } from "../src/domain/model.ts";
import { parseArgs, summaryLine } from "./aa-eval-cli.ts";
import { loadAaEvalPages, loadAaPages } from "./aa-page.ts";
import { loadCatalogByFamily } from "./catalog-by-family.ts";
import { TextFiles } from "./effects/files.ts";
import { COVERED_FAMILIES } from "./plan-families.ts";
import { readPriorEvals } from "./prior-evals.ts";

const ROOT = new URL("..", import.meta.url);
const OUTPUT = new URL("src/data/aa-evals.json", ROOT);

/** The rows the file holds now; none when there is no file yet. */
const readPriorRows = readPriorEvals(OUTPUT).pipe(
	Effect.map(({ rows }) => rows),
	Effect.catchTag("FileReadError", (error) => {
		const cause = error.cause;
		if (!(cause instanceof Error && "code" in cause && cause.code === "ENOENT"))
			return Effect.fail(error);
		return Console.log(
			`No ${OUTPUT.pathname} yet: no figures to carry forward`,
		).pipe(Effect.as([]));
	}),
);

const logSummary = Effect.fnUntraced(function* (
	rows: Parameters<typeof summaryLine>[0],
	skips: Skips,
) {
	yield* Console.log(summaryLine(rows));
	if (skips.families.size)
		yield* Console.log(
			`No catalog family for ${[...skips.families].join(", ")}`,
		);
	if (skips.efforts.size)
		yield* Console.log(
			`No catalog effort for ${[...skips.efforts].join(", ")}`,
		);
	if (skips.mappedToDefault.size)
		yield* Console.log(
			`Mapped to the sole default variant: ${[...skips.mappedToDefault].join(", ")}`,
		);
});

const logCarry = Effect.fnUntraced(function* (carry: CarryReport) {
	yield* Console.log(
		`Cost per task: ${carry.costFresh} rows fresh, ${carry.costCarried} carried forward`,
	);
	yield* Console.log(
		`Tokens and time per task: ${carry.figuresFresh} rows fresh, ${carry.figuresCarried} carried forward`,
	);
	if (carry.withoutFigures)
		yield* Console.log(
			`${carry.withoutFigures} rows have no cost, or no tokens and time, from any run`,
		);
});

const loadImports = Effect.gen(function* () {
	const { html, evalHtml } = yield* parseArgs(process.argv.slice(2));
	const byFamily = yield* loadCatalogByFamily(ROOT);
	const modelPages = yield* loadAaPages(COVERED_FAMILIES, html);
	const evalPages = yield* loadAaEvalPages(evalHtml);
	const prior = yield* readPriorRows;
	return { modelPages, evalPages, byFamily, prior };
});

const main = Effect.gen(function* () {
	const files = yield* TextFiles;
	const { rows, skips, carry, warnings } = yield* importAaEvals(
		yield* loadImports,
	);
	yield* logSummary(rows, skips);
	yield* logCarry(carry);
	for (const warning of warnings) yield* Console.warn(warning);
	const output = yield* Schema.decodeUnknownEffect(AaEvalsDatasetSchema)({
		fetchedAt: new Date(yield* Clock.currentTimeMillis).toISOString(),
		source: "Artificial Analysis website (model and eval page flight payloads)",
		evals: [...AA_EVAL_IDS],
		taskCounts: Object.fromEntries(
			AA_EVAL_IDS.map((id) => [id, AA_EVAL_INDEX[id].tasks]),
		),
		rows,
	});
	yield* files.write(OUTPUT, `${JSON.stringify(output, null, 2)}\n`);
});

await Effect.runPromise(
	main.pipe(
		Effect.provide(Layer.mergeAll(TextFiles.layer, FetchHttpClient.layer)),
	),
);
