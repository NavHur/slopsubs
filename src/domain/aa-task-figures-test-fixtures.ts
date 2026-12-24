// Runs the AA eval import on fixture pages.

import { Effect } from "effect";
import { importAaEvals as importAaEvalsEffect } from "./aa-task-figures";
import {
	ALPHA,
	SONNET,
	evalPageOf,
	evalPageRecord,
	evalPagesOf,
	modelRecord,
	pageOf,
} from "./aa-test-pages";
import type { AaEvalId } from "./eval-units";
import { familyId } from "./test-ids";
import { benchmarkPoint } from "./test-points";

export function importAaEvals(...args: Parameters<typeof importAaEvalsEffect>) {
	return Effect.runSync(importAaEvalsEffect(...args));
}

export function catalogOf(...families: string[]) {
	return new Map(
		families.map((family) => [
			family,
			[benchmarkPoint({ family: familyId(family), effort: "max" })],
		]),
	);
}

export type PriorRow = Parameters<typeof importAaEvals>[0]["prior"][number];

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
