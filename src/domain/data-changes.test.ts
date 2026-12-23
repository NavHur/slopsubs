import { describe, expect, it } from "vite-plus/test";
import { hasDataChanges, summarizeDataChanges } from "./data-changes";
import { astra, argon, point, snapshot } from "./data-changes-test-fixtures";
import { printedScoreGap } from "./rounding";
import { familyId } from "./test-ids";

describe("summarizeDataChanges", () => {
	it("reports only refetched files when nothing but timestamps moved", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ fetchedAt: "2026-11-15T03:00:00.000Z" }),
		);
		expect(hasDataChanges(changes)).toBe(false);
		expect(changes.refetchedFiles).toContain("benchmarks.json");
		expect(changes.changedFiles).toEqual([]);
	});

	it("reports no change between identical snapshots", () => {
		const changes = summarizeDataChanges(snapshot(), snapshot());
		expect(hasDataChanges(changes)).toBe(false);
		expect(changes.refetchedFiles).toEqual([]);
	});

	it("names a family AA started listing", () => {
		const fresh = point(familyId("muse-spark-1-4"), { name: "Muse Spark" });
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ catalog: [point(astra), point(argon), fresh] }),
		);
		expect(changes.familiesAdded).toEqual([
			{ family: "muse-spark-1-4", name: "Muse Spark" },
		]);
		expect(changes.changedFiles).toEqual(["benchmarks.json"]);
		expect(hasDataChanges(changes)).toBe(true);
	});

	it("names a family AA stopped listing", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ catalog: [point(astra)] }),
		);
		expect(changes.familiesRemoved).toEqual([
			{ family: argon, name: "Gemini 4 Argon" },
		]);
	});
});

describe("summarizeDataChanges scores", () => {
	it("reports a score that moved, per benchmark", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra, { score: 72.5 })] }),
		);
		expect(changes.scores).toContainEqual({
			benchmark: "intelligence",
			family: astra,
			name: "GPT-6 Astra",
			effortLabel: "High",
			kind: "moved",
			before: 70,
			after: 72.5,
		});
		expect(changes.scores.map((s) => s.benchmark)).toContain("gdp-pdf");
	});

	it.each([70.01, 70.04, 69.95])(
		"leaves out a 70 to %d move that prints the same but still counts it",
		(now) => {
			const changes = summarizeDataChanges(
				snapshot(),
				snapshot({ shipped: [point(astra, { score: now })] }),
			);
			expect(changes.scores).toEqual([]);
			expect(hasDataChanges(changes)).toBe(true);
		},
	);

	it.each([
		[31.65, 31.55],
		[-0.04, 0.04],
	])("leaves out %d to %d when both print alike", (was, now) => {
		const changes = summarizeDataChanges(
			snapshot({ shipped: [point(astra, { score: was })] }),
			snapshot({ shipped: [point(astra, { score: now })] }),
		);
		expect(changes.scores).toEqual([]);
	});
});

describe("summarizeDataChanges printed scores", () => {
	it.each([
		["intelligence", 70, 70.1, 70, 70.1, 0.1],
		["intelligence", 70.1, 70, 70.1, 70, -0.1],
		["intelligence", 45.6, 45.7, 45.6, 45.7, 0.1],
		["intelligence", 70, 70.09, 70, 70.1, 0.1],
		["aa-briefcase", 1797.05, 1796.94, 1797, 1796.9, -0.1],
		["intelligence", 0.15, 0.25, 0.1, 0.3, 0.2],
		["intelligence", 31.65, 31.75, 31.6, 31.8, 0.2],
		["omniscience", -0.11, -0.04, -0.1, 0, 0.1],
	] as const)(
		"reports %s %d to %d as printed, %d to %d, moving by the gap %d",
		(benchmark, was, now, printedBefore, printedAfter, move) => {
			const changes = summarizeDataChanges(
				snapshot({ shipped: [point(astra, { score: was })] }),
				snapshot({ shipped: [point(astra, { score: now })] }),
			);
			expect(changes.scores).toContainEqual(
				expect.objectContaining({
					benchmark,
					kind: "moved",
					before: printedBefore,
					after: printedAfter,
				}),
			);
			const [change] = changes.scores;
			if (change?.kind !== "moved") throw new Error("expected a moved score");
			expect(printedScoreGap(change.before, change.after)).toBe(move);
		},
	);
});

describe("summarizeDataChanges score points", () => {
	it("reports a new effort point of a family already on the board", () => {
		const low = point(astra, {
			id: "astra-low",
			effort: "low",
			effortLabel: "Low",
		});
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra), low] }),
		);
		expect(changes.scores).toContainEqual(
			expect.objectContaining({
				benchmark: "intelligence",
				effortLabel: "Low",
				kind: "new",
				after: 70,
			}),
		);
	});

	it("reports a point that lost its score", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra, { score: null })] }),
		);
		expect(changes.scores).toContainEqual(
			expect.objectContaining({ kind: "unscored", before: 70 }),
		);
	});

	it("leaves a family new to the catalog to the families sections", () => {
		const muse = point(familyId("muse-spark-1-4"), { name: "Muse Spark" });
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({
				catalog: [point(astra), point(argon), muse],
				shipped: [point(astra), muse],
			}),
		);
		expect(changes.familiesAdded).toHaveLength(1);
		expect(changes.scores).toEqual([]);
	});
});

describe("summarizeDataChanges board rows", () => {
	it("reports a catalog family gaining its first row on a board", () => {
		const changes = summarizeDataChanges(
			snapshot({ gdpPdf: [point(astra)] }),
			snapshot({ gdpPdf: [point(astra), point(argon)] }),
		);
		expect(changes.scores).toEqual([
			expect.objectContaining({
				benchmark: "gdp-pdf",
				family: argon,
				kind: "new",
				after: 70,
			}),
		]);
	});

	it("reports a catalog family losing its only row on a board", () => {
		const changes = summarizeDataChanges(
			snapshot({ gdpPdf: [point(astra), point(argon)] }),
			snapshot({ gdpPdf: [point(astra)] }),
		);
		expect(changes.scores).toEqual([
			expect.objectContaining({
				benchmark: "gdp-pdf",
				family: argon,
				kind: "unscored",
				before: 70,
			}),
		]);
	});
});
