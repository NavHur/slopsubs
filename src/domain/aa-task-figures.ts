// Builds the AA eval rows: scores and cost from model pages, tokens from eval pages,
// time from tokens over output speed; a figure a page drops is carried forward.

import { Effect, Order } from "effect";
import {
	checkTokenWeights,
	tokensByRecord,
	type EvalTokens,
} from "./aa-eval-tokens";
import {
	readModels,
	resolveRows,
	rowKey,
	type EvalRow,
	type ModelReading,
	type ResolvedRow,
	type Skips,
} from "./aa-evals";
import { AaImportError } from "./aa-import-error";
import { readAaModelPages } from "./aa-model-pages";
import { AA_EVAL_IDS, EFFORTS } from "./enums";
import type { AaEvalId } from "./eval-units";
import { flightFromHtml } from "./flight";
import type { BenchmarkPoint } from "./model";
import { roundedOrNull } from "./rounding";

const SECONDS_DECIMALS = 1;

/** A row as the dataset ships it: the time its tokens take, not the speed. */
type DatasetRow = Omit<ResolvedRow, "outputSpeed"> & {
	secondsPerTask: number | null;
};

/** A row of the dataset as it stands, whose figures a run may keep. */
type PriorRow = Omit<DatasetRow, "score">;

type ImportInput = {
	/** The HTML of AA's model pages. */
	modelPages: readonly string[];
	/** The HTML of AA's eval pages, by the eval each was fetched for. */
	evalPages: ReadonlyMap<AaEvalId, string>;
	byFamily: Map<string, BenchmarkPoint[]>;
	/** The rows the dataset holds now, for figures AA no longer publishes. */
	prior: readonly PriorRow[];
};

/** How many rows have each task figure fresh from AA or carried forward from
 * the prior dataset. Tokens and time count as one figure, present only when
 * both are, and carried when its tokens are. `withoutFigures` counts rows still
 * missing the cost or that pair. */
export type CarryReport = {
	costFresh: number;
	costCarried: number;
	figuresFresh: number;
	figuresCarried: number;
	withoutFigures: number;
};

type ImportResult = { rows: DatasetRow[]; skips: Skips; carry: CarryReport };

/** The model's rows with the tokens its eval-page record gives them. */
function withTokens(
	model: ModelReading,
	tokens: EvalTokens | undefined,
): EvalRow[] {
	return model.rows.map((row) => ({
		...row,
		tokensPerTask: roundedOrNull(tokens?.get(row.eval), 0),
	}));
}

/** The row's tokens, or the last ones read when AA published none, and the time
 * they take at this run's output speed. Without a speed, tokens and time keep
 * their last values together. */
function tokensAndTime(
	{ tokensPerTask, outputSpeed }: ResolvedRow,
	before: PriorRow | undefined,
) {
	const priorTokens = before?.tokensPerTask ?? null;
	if (outputSpeed === null)
		return {
			tokensPerTask: priorTokens,
			secondsPerTask: before?.secondsPerTask ?? null,
		};
	const tokens = tokensPerTask ?? priorTokens;
	return {
		tokensPerTask: tokens,
		secondsPerTask: roundedOrNull(
			tokens === null ? null : tokens / outputSpeed,
			SECONDS_DECIMALS,
		),
	};
}

/** The dataset row, with any figure AA did not publish taken from `before`. */
function carryRow(row: ResolvedRow, before: PriorRow | undefined): DatasetRow {
	const { outputSpeed: _, ...published } = row;
	return {
		...published,
		costPerTaskUsd: row.costPerTaskUsd ?? before?.costPerTaskUsd ?? null,
		...tokensAndTime(row, before),
	};
}

/** By family, then effort and eval as their enums list them, so the file does
 * not follow the order AA's pages list models in. */
const byPlaceAndEval = Order.combineAll<DatasetRow>([
	Order.mapInput(Order.String, (r) => r.family),
	Order.mapInput(Order.Number, (r) => EFFORTS.indexOf(r.effort)),
	Order.mapInput(Order.Number, (r) => AA_EVAL_IDS.indexOf(r.eval)),
]);

function count<Row>(rows: readonly Row[], has: (r: Row) => boolean) {
	return rows.filter(has).length;
}
function hasCost(r: Pick<DatasetRow, "costPerTaskUsd">) {
	return r.costPerTaskUsd !== null;
}
function hasFreshTokensAndTime(r: ResolvedRow) {
	return r.tokensPerTask !== null && r.outputSpeed !== null;
}
function hasTokensAndTime(r: DatasetRow) {
	return r.tokensPerTask !== null && r.secondsPerTask !== null;
}

function carryReport(
	fresh: readonly ResolvedRow[],
	carried: readonly DatasetRow[],
): CarryReport {
	const costFresh = count(fresh, hasCost);
	const figuresFresh = count(fresh, hasFreshTokensAndTime);
	return {
		costFresh,
		costCarried: count(carried, hasCost) - costFresh,
		figuresFresh,
		figuresCarried: count(carried, hasTokensAndTime) - figuresFresh,
		withoutFigures: count(carried, (r) => !hasCost(r) || !hasTokensAndTime(r)),
	};
}

/** Fails when a whole kind of figure is missing from a run: AA has moved its
 * pages again, which carrying figures forward must not hide. */
const checkSomethingFresh = Effect.fnUntraced(function* (carry: CarryReport) {
	if (!carry.costFresh)
		yield* new AaImportError({
			message: "AA's model pages gave no fresh cost for any row",
		});
	if (!carry.figuresFresh)
		yield* new AaImportError({
			message: "AA's eval pages gave no fresh tokens for any row",
		});
});

export const importAaEvals = Effect.fnUntraced(function* (input: ImportInput) {
	const { raw, reconciled } = yield* readWebsite(input);
	const { rows: fresh, skips } = yield* resolveRows(raw, input.byFamily);
	if (!fresh.length)
		return yield* new AaImportError({
			message: "No eval rows matched the catalog",
		});
	const { rows, carry } = carryForward(fresh, input.prior);
	yield* checkSomethingFresh(carry);
	if (input.evalPages.size === AA_EVAL_IDS.length && !reconciled)
		return yield* new AaImportError({
			message:
				"AA's eval pages gave no model with all eval counts and a usable index output token total to check the weights",
		});
	return {
		rows: [...rows].sort(byPlaceAndEval),
		skips,
		carry,
	} satisfies ImportResult;
});

function carryForward(
	fresh: readonly ResolvedRow[],
	priorRows: readonly PriorRow[],
) {
	const prior = new Map(priorRows.map((r) => [rowKey(r), r]));
	const rows = fresh.map((row) => carryRow(row, prior.get(rowKey(row))));
	return { rows, carry: carryReport(fresh, rows) };
}

/** The pages' rows with their tokens and output speed, and whether any model's
 * token counts were reconciled with its index total. */
const readWebsite = Effect.fnUntraced(function* (input: ImportInput) {
	const tokens = yield* evalTokens(input.evalPages);
	const catalog = [...input.byFamily.values()].flat();
	const models = yield* readModels(
		yield* readAaModelPages(input.modelPages, catalog),
	);
	const reconciled = yield* Effect.forEach(models, (model) =>
		checkTokenWeights(model, tokens.get(model.id)),
	);
	const raw = models.flatMap((model) =>
		withTokens(model, tokens.get(model.id)),
	);
	if (!raw.length)
		return yield* new AaImportError({
			message: "No eval rows extracted from website",
		});
	return { raw, reconciled: reconciled.some(Boolean) };
});

const evalTokens = Effect.fnUntraced(function* (
	pages: ImportInput["evalPages"],
) {
	const flights = new Map<AaEvalId, string>();
	for (const [evalId, html] of pages)
		flights.set(evalId, yield* flightFromHtml(html));
	return yield* tokensByRecord(flights);
});
