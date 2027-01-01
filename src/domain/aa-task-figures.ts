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
	type EvalRow,
	type ModelReading,
	type ResolvedRow,
	type Skips,
} from "./aa-evals";
import { AaImportError } from "./aa-import-error";
import { readAaModelPages } from "./aa-model-pages";
import {
	type DatasetRow,
	keepListedRows,
	priorOfSameRelease,
	reusedKeys,
} from "./aa-prior-rows";
import { AA_EVAL_IDS, EFFORTS } from "./enums";
import type { AaEvalId } from "./eval-units";
import { flightFromHtml } from "./flight";
import type { CatalogPoint } from "./model";
import { placeKey, type ReleaseChecked } from "./release-identity";
import { roundedOrNull } from "./rounding";

const SECONDS_DECIMALS = 1;

type ImportInput = {
	/** The HTML of AA's model pages. */
	modelPages: readonly string[];
	/** The HTML of AA's eval pages, by the eval each was fetched for. */
	evalPages: ReadonlyMap<AaEvalId, string>;
	byFamily: Map<string, CatalogPoint[]>;
	/** The rows the dataset holds now: figures AA no longer publishes, and whole
	 * rows for a family whose key AA gave to another release. */
	prior: readonly DatasetRow[];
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

type ImportResult = {
	rows: DatasetRow[];
	skips: Skips;
	carry: CarryReport;
	/** Keys AA gave to another release, and what the import did about each. */
	warnings: string[];
};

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
	before: DatasetRow | undefined,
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
function carryRow(
	row: ResolvedRow,
	before: ReleaseChecked<DatasetRow> | undefined,
): DatasetRow {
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

/** Fails a run that read no row, unless every catalog family's key was reused
 * and the dataset's rows stand in. */
const checkSomeRows = Effect.fnUntraced(function* (
	read: { raw: number; fresh: number; kept: number },
	everyFamilyReused: boolean,
) {
	if (read.fresh || (read.kept && everyFamilyReused)) return;
	yield* new AaImportError({
		message: read.raw
			? "No eval rows matched the catalog"
			: "No eval rows extracted from website",
	});
});

/** AA's rows filed under the catalog, without the places where AA lists another
 * release, and the dataset's rows that stand in for them. */
const fileRows = Effect.fnUntraced(function* (
	{ byFamily, prior }: ImportInput,
	{ raw, models }: { raw: EvalRow[]; models: readonly ModelReading[] },
) {
	const reused = reusedKeys(models, byFamily);
	const listed = raw.filter(
		(row) => !reused.places.has(placeKey(row.family, row.effort)),
	);
	const { rows: fresh, skips } = yield* resolveRows(listed, byFamily);
	const held = keepListedRows(reused.families, fresh, prior, byFamily);
	yield* checkSomeRows(
		{ raw: raw.length, fresh: fresh.length, kept: held.kept.length },
		[...byFamily.keys()].every((family) => reused.families.has(family)),
	);
	return { fresh, skips, held };
});

export const importAaEvals = Effect.fnUntraced(function* (input: ImportInput) {
	const website = yield* readWebsite(input);
	const { fresh, skips, held } = yield* fileRows(input, website);
	const { rows, warnings } = carryForward(fresh, input.prior);
	const written = [...rows, ...held.kept];
	const carry = carryReport(fresh, written);
	// A run that only keeps the dataset's rows read nothing to check.
	if (fresh.length) {
		yield* checkSomethingFresh(carry);
		if (input.evalPages.size === AA_EVAL_IDS.length && !website.reconciled)
			return yield* new AaImportError({
				message:
					"AA's eval pages gave no model with all eval counts and a usable index output token total to check the weights",
			});
	}
	return {
		rows: [...written].sort(byPlaceAndEval),
		skips,
		carry,
		warnings: [...held.warnings, ...warnings],
	} satisfies ImportResult;
});

function carryForward(
	fresh: readonly ResolvedRow[],
	priorRows: readonly DatasetRow[],
) {
	const { priorOf, warnings } = priorOfSameRelease(priorRows);
	const rows = fresh.map((row) => carryRow(row, priorOf(row)));
	return { rows, warnings };
}

/** The pages' models, their rows with tokens and output speed, and whether any model's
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
	return { raw, models, reconciled: reconciled.some(Boolean) };
});

const evalTokens = Effect.fnUntraced(function* (
	pages: ImportInput["evalPages"],
) {
	const flights = new Map<AaEvalId, string>();
	for (const [evalId, html] of pages)
		flights.set(evalId, yield* flightFromHtml(html));
	return yield* tokensByRecord(flights);
});
