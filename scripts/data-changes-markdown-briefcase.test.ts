import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import type { ScoreChange } from "../src/domain/data-changes.ts";
import { FamilyIdSchema } from "../src/domain/model.ts";
import { printedScore } from "../src/domain/rounding.ts";
import {
	none,
	point,
	BRIEFCASE_HEADING,
	sectionLines,
} from "./data-changes-markdown-fixtures.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";

function briefcase(before: number, after: number): ScoreChange {
	return {
		...point,
		benchmark: "aa-briefcase",
		kind: "moved",
		before: printedScore(before),
		after: printedScore(after),
	};
}

describe("an AA Briefcase move over 3 Elo", () => {
	it("is listed with its model, effort, old and new rating and gap", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [
					briefcase(1670.7, 1664.2),
					{ ...briefcase(1600, 1603.1), effortLabel: "Medium" },
					{ ...briefcase(1797, 1796.9), effortLabel: "Low" },
				],
				changedFiles: ["aa-evals.json", "chart-benchmarks.json"],
			},
			[],
		);
		expect(sectionLines(body, BRIEFCASE_HEADING)).toEqual([
			"- GPT-6 Astra (High): 1670.7 → 1664.2 (−6.5)",
			"- GPT-6 Astra (Medium): 1600.0 → 1603.1 (+3.1)",
		]);
		expect(sectionLines(body, "### Scores")).toEqual([
			"- AA Briefcase: GPT-6 Astra (High) 1670.7 → 1664.2 (−6.5)",
			"- AA Briefcase: GPT-6 Astra (Medium) 1600.0 → 1603.1 (+3.1)",
			"- AA Briefcase: GPT-6 Astra (Low) 1797.0 → 1796.9 (−0.1)",
		]);
	});
});

describe("the list of AA Briefcase moves", () => {
	it("lists all 41 moves in both score sections", () => {
		const scores = Array.from({ length: 41 }, (_, i) => ({
			...briefcase(1600, 1604),
			family: Schema.decodeSync(FamilyIdSchema)(`model-${i}`),
			name: `Model ${i + 1}`,
		}));
		const body = renderDataChanges({ ...none, scores }, []);
		expect(sectionLines(body, BRIEFCASE_HEADING)).toEqual(
			scores.map(({ name }) => `- ${name} (High): 1600.0 → 1604.0 (+4.0)`),
		);
		expect(sectionLines(body, "### Scores")).toEqual(
			scores.map(
				({ name }) => `- AA Briefcase: ${name} (High) 1600.0 → 1604.0 (+4.0)`,
			),
		);
	});

	it("leaves out a move of exactly 3 and other evals' moves", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [
					briefcase(1600, 1603),
					{ ...briefcase(40, 50), benchmark: "terminalbench-4-1" },
				],
			},
			[],
		);
		expect(sectionLines(body, BRIEFCASE_HEADING)).toEqual([]);
	});
});
