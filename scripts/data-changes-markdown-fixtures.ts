// The changes and body readers the data-changes markdown tests share.

import { Schema } from "effect";
import type {
	DataChanges,
	ScoreChange,
	ValueChange,
} from "../src/domain/data-changes.ts";
import { FamilyIdSchema, PlanIdSchema } from "../src/domain/model.ts";
import { printedScore } from "../src/domain/rounding.ts";

export const astra = Schema.decodeSync(FamilyIdSchema)("gpt-6-astra");

export const none: DataChanges = {
	familiesAdded: [],
	familiesRemoved: [],
	scores: [],
	prices: [],
	planValues: [],
	planFields: [],
	taskFigures: [],
	frontier: [],
	identities: [],
	changedFiles: [],
	refetchedFiles: [],
};

export const point = {
	benchmark: "intelligence",
	family: astra,
	name: "GPT-6 Astra",
	effortLabel: "High",
} as const;

export const scoreChange: ScoreChange = {
	...point,
	kind: "moved",
	before: printedScore(70),
	after: printedScore(72.5),
};

export const valueChange: ValueChange = {
	planId: Schema.decodeSync(PlanIdSchema)("chatgpt-pro-200"),
	label: "Pro",
	family: astra,
	name: "GPT-6 Astra",
	before: 21,
	after: 25,
};

export const VALUE_NUMBERS = /: (\S+) → (\S+) API value per dollar/;
export const INPUT_PRICES = /: (\S+) \/ \S+ → (\S+) \/ \S+ per MTok/;
export const OUTPUT_PRICES = /: \S+ \/ (\S+) → \S+ \/ (\S+) per MTok/;

/** The printed before and after numbers a pattern captures from the body. */
export function movesOf(body: string, pattern: RegExp): [string, string] {
	const match = pattern.exec(body);
	if (!match) throw new Error(`No line matches ${pattern} in:\n${body}`);
	return [match[1], match[2]];
}

export const BRIEFCASE_HEADING =
	"### AA Briefcase moves over 3 Elo, taken from AA";

export function sectionLines(body: string, heading: string): string[] {
	const lines = body.split("\n");
	const start = lines.indexOf(heading);
	if (start < 0) return [];
	return lines.slice(start + 2, lines.indexOf("", start + 2));
}
