// Runs the AA eval import on fixture pages.

import { Effect } from "effect";
import { importAaEvals as importAaEvalsEffect } from "./aa-task-figures";
import {
	ALPHA,
	LISTING,
	SONNET,
	evalPageOf,
	evalPageRecord,
	evalPagesOf,
	modelRecord,
	pageOf,
} from "./aa-test-pages";
import type { AaEvalId } from "./eval-units";
import type { CatalogPoint, Effort } from "./model";
import { familyId } from "./test-ids";
import { benchmarkPoint } from "./test-points";

export function importAaEvals(...args: Parameters<typeof importAaEvalsEffect>) {
	return Effect.runSync(importAaEvalsEffect(...args));
}

/** The catalog's point for a model `modelRecord` lists. */
export function catalogPoint(
	family: string,
	effort: Effort = "max",
): CatalogPoint {
	return {
		...benchmarkPoint({ family: familyId(family), name: family, effort }),
		released: LISTING.releaseDate,
	};
}

export function catalogOf(...families: string[]) {
	return new Map(families.map((family) => [family, [catalogPoint(family)]]));
}

export type PriorRow = Parameters<typeof importAaEvals>[0]["prior"][number];

/** A prior dataset row, by default Sonnet's at max for one eval. */
export function priorRow(over: Partial<PriorRow> = {}): PriorRow {
	return {
		family: SONNET.slug,
		effort: "max",
		eval: "omniscience",
		release: { name: SONNET.slug, released: LISTING.releaseDate },
		score: 30,
		costPerTaskUsd: 1.5,
		tokensPerTask: 1000,
		secondsPerTask: 7.5,
		...over,
	};
}

export type Inputs = {
	models?: object[];
	evalPages?: Map<AaEvalId, string>;
	prior?: PriorRow[];
	byFamily?: ReturnType<typeof catalogOf>;
};

export function run({
	models = [modelRecord()],
	evalPages = evalPagesOf({}),
	prior = [],
	byFamily = catalogOf(SONNET.slug, ALPHA.slug),
}: Inputs = {}) {
	return importAaEvals({
		modelPages: [pageOf(models)],
		evalPages,
		byFamily,
		prior,
	});
}

export function figuresOf(rows: ReturnType<typeof run>["rows"]) {
	return Object.fromEntries(rows.map((r) => [r.eval, r.costPerTaskUsd]));
}

/** Sonnet's row for an eval. */
export function rowOf(rows: ReturnType<typeof run>["rows"], evalId: string) {
	return rows.find((r) => r.family === SONNET.slug && r.eval === evalId);
}

/** Sonnet's record on the AA Briefcase page, with other counts if given. */
export function briefcaseRecord(
	counts: { answerTokens: number; reasoningTokens: number } = SONNET
		.tokenCounts["aa-briefcase"],
) {
	return { ...evalPageRecord("aa-briefcase"), tokenCounts: counts };
}

/** Every eval's page listing Sonnet, with `evalId`'s page replaced. */
export function withPage(evalId: AaEvalId, page: string) {
	return new Map<AaEvalId, string>([...evalPagesOf({}), [evalId, page]]);
}

/** The AA Briefcase page alone, listing the given records. */
export function briefcasePage(...records: object[]) {
	return new Map([["aa-briefcase" as const, evalPageOf(records)]]);
}
