// Imports AA's per-eval Intelligence Index scores and task figures into
// src/data/aa-evals.json; a figure AA stops publishing keeps its prior value.

import { Clock, Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { AA_EVAL_INDEX } from "../src/domain/aa-eval-index.ts";
import type { Skips } from "../src/domain/aa-evals.ts";
import {
	importAaEvals,
	type CarryReport,
} from "../src/domain/aa-task-figures.ts";
import { AA_EVAL_IDS } from "../src/domain/enums.ts";
import { AaEvalsDataset } from "../src/domain/model.ts";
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
		console.log(`No ${OUTPUT.pathname} yet: no figures to carry forward`);
		return Effect.succeed([]);
	}),
);

function logSummary(
	rows: Parameters<typeof summaryLine>[0],
	skips: Skips,
): void {
	console.log(summaryLine(rows));
	if (skips.families.size)
		console.log(`No catalog family for ${[...skips.families].join(", ")}`);
	if (skips.efforts.size)
		console.log(`No catalog effort for ${[...skips.efforts].join(", ")}`);
	if (skips.mappedToDefault.size)
		console.log(
			`Mapped to the sole default variant: ${[...skips.mappedToDefault].join(", ")}`,
		);
}

function logCarry(carry: CarryReport): void {
	console.log(
		`Cost per task: ${carry.costFresh} rows fresh, ${carry.costCarried} carried forward`,
	);
	console.log(
		`Tokens and time per task: ${carry.figuresFresh} rows fresh, ${carry.figuresCarried} carried forward`,
	);
	if (carry.withoutFigures)
		console.log(
			`${carry.withoutFigures} rows have no cost, or no tokens and time, from any run`,
		);
}

const main = Effect.gen(function* () {
	const files = yield* TextFiles;
	const { html, evalHtml } = yield* parseArgs(process.argv.slice(2));
	const byFamily = yield* loadCatalogByFamily(ROOT);
	const modelPages = yield* loadAaPages(COVERED_FAMILIES, html);
	const evalPages = yield* loadAaEvalPages(evalHtml);
	const prior = yield* readPriorRows;
	const { rows, skips, carry } = yield* importAaEvals({
		modelPages,
		evalPages,
		byFamily,
		prior,
	});
	logSummary(rows, skips);
	logCarry(carry);
	const output = yield* Schema.decodeUnknownEffect(AaEvalsDataset)({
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
