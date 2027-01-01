import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	evalPoints as evalPointsEffect,
	frontierCodePoints as frontierCodePointsEffect,
} from "./leaderboards";
import type {
	AaEvalRow,
	BenchmarkPoint,
	FamilyId,
	FrontierCodeRow,
} from "./model";
import { isOfRelease } from "./release-identity";
import { familyId } from "./test-ids";

function evalPoints(...args: Parameters<typeof evalPointsEffect>) {
	return Effect.runSync(evalPointsEffect(...args));
}
function frontierCodePoints(
	...args: Parameters<typeof frontierCodePointsEffect>
) {
	return Effect.runSync(frontierCodePointsEffect(...args));
}

const OPUS = familyId("claude-opus-5-5");
const SOL = familyId("gpt-6-1-sol");

function catalogPoint(
	family: FamilyId,
	effort: BenchmarkPoint["effort"],
	effortLabel: string,
	effortOrder: number,
): BenchmarkPoint {
	return {
		id: `${family}-${effort}`,
		family,
		name: family.toUpperCase(),
		lab: "lab",
		labName: "Lab",
		deprecated: false,
		effort,
		effortLabel,
		effortOrder,
		score: 50,
		costPerTaskUsd: 1,
		tokensPerTask: 1000,
		secondsPerTask: 120,
		inputPricePerMTokUsd: 2,
		outputPricePerMTokUsd: 10,
	};
}

const CATALOG = [
	catalogPoint(OPUS, "max", "max", 60),
	catalogPoint(SOL, "none", "Non-reasoning", 0),
];

function row(family: FamilyId, effort: FrontierCodeRow["effort"]) {
	return { family, effort, score: 42, costPerTaskUsd: 3, tokensPerTask: 900 };
}

describe("frontierCodePoints", () => {
	it("scores and costs a point from the row, names and prices it from the catalog", () => {
		const [point] = frontierCodePoints([row(OPUS, "max")], CATALOG);
		expect(point).toMatchObject({
			family: OPUS,
			name: "CLAUDE-OPUS-5-5",
			effort: "max",
			score: 42,
			costPerTaskUsd: 3,
			tokensPerTask: 900,
			inputPricePerMTokUsd: 2,
		});
	});

	it("leaves the catalog's time per task off, since FrontierCode has none", () => {
		const [point] = frontierCodePoints([row(OPUS, "max")], CATALOG);
		expect(point?.secondsPerTask).toBeNull();
	});

	it("labels an effort the family lacks in the catalog as other families do", () => {
		const [point] = frontierCodePoints([row(OPUS, "none")], CATALOG);
		expect(point).toMatchObject({
			effort: "none",
			effortLabel: "Non-reasoning",
			effortOrder: 0,
		});
	});

	it("refuses a family the catalog doesn't know", () => {
		const unknown = familyId("swe-2");
		expect(() => frontierCodePoints([row(unknown, "max")], CATALOG)).toThrow(
			"swe-2",
		);
	});
});

function evalRow(
	family: FamilyId,
	effort: AaEvalRow["effort"],
	extra: Partial<AaEvalRow> = {},
) {
	const unchecked: AaEvalRow = {
		family,
		effort,
		eval: "terminalbench-4-1",
		release: { name: "Model", released: "2026-12-01" },
		score: 0.5,
		costPerTaskUsd: 2,
		tokensPerTask: 50_000,
		secondsPerTask: 500,
		...extra,
	};
	if (!isOfRelease(unchecked, unchecked.release))
		throw new Error("A row is of its own release");
	return unchecked;
}

function scoreOn(evalId: AaEvalRow["eval"]) {
	return evalPoints(
		[evalRow(OPUS, "max", { eval: evalId, score: 0.5707 })],
		CATALOG,
		evalId,
	)[0].score;
}

describe("evalPoints", () => {
	it("scores and costs a point from the eval row, names it from the catalog", () => {
		const [point] = evalPoints(
			[evalRow(OPUS, "max")],
			CATALOG,
			"terminalbench-4-1",
		);
		expect(point).toMatchObject({
			family: OPUS,
			name: "CLAUDE-OPUS-5-5",
			effort: "max",
			score: 50,
			costPerTaskUsd: 2,
			tokensPerTask: 50_000,
			secondsPerTask: 500,
			inputPricePerMTokUsd: 2,
		});
	});

	it("converts a percent eval's fraction to points and leaves index evals as is", () => {
		expect(scoreOn("terminalbench-4-1")).toBe(57.07);
		expect(scoreOn("omniscience")).toBe(0.5707);
		expect(scoreOn("aa-briefcase")).toBe(0.5707);
	});

	it("refuses a family the catalog doesn't know", () => {
		const unknown = familyId("swe-2");
		expect(() =>
			evalPoints([evalRow(unknown, "max")], CATALOG, "terminalbench-4-1"),
		).toThrow(unknown);
	});
});
