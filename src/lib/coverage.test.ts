import { describe, expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import type { FamilyId, Plan } from "#/domain/model";
import { plan, reported } from "#/domain/recommend-test-fixtures";
import { planValue } from "#/domain/value";
import {
	type Coverage,
	chartCoverage,
	undrawnLines,
	undrawnReason,
} from "./coverage";
import { COVERED_FAMILIES, familyName } from "./families";
import type { Drawn } from "./pagePlot";
import { parseViewSearch } from "./view";
import { viewPlot } from "./viewPlotFixture";

const [drawn, uncosted, unscored, unplanned, uncapped] = COVERED_FAMILIES;

/** A plan with a known cap for one of the two models it includes. */
const picked = plan("picked", {
	families: [drawn, uncapped],
	reportedCap: reported({ [drawn]: 100 }),
	maxEffortByFamily: { [drawn]: "medium" },
});

const COVERAGE: Coverage = {
	benchmarkName: "Test Bench",
	scored: new Map([
		[drawn, ["low", "high"]],
		[uncosted, []],
		[unplanned, ["low"]],
		[uncapped, ["low"]],
	]),
	plans: [planValue(picked, [])],
	hiddenEfforts: [],
};

/** What a chart has lines for: the picked plan with this model. */
function linesFor(family: FamilyId): Drawn {
	return { pricings: new Set([picked.id]), families: new Set([family]) };
}

const NO_LINES: Drawn = { pricings: new Set(), families: new Set() };

describe("why a chart draws nothing for a model", () => {
	it("says which model has no time on a chart that weighs time", () => {
		expect(undrawnLines(COVERAGE, [drawn], linesFor(unplanned))).toEqual([
			`No time per task on Test Bench: ${familyName(drawn)}.`,
		]);
	});

	it("is first what the benchmark lacks", () => {
		expect(undrawnReason(COVERAGE, unscored)).toBe("No Test Bench score");
		expect(undrawnReason(COVERAGE, uncosted)).toBe("No Test Bench cost");
	});

	it("is then what the picked plans lack", () => {
		expect(undrawnReason(COVERAGE, drawn)).toBeNull();
		expect(undrawnReason(COVERAGE, unplanned)).toBe("Not in the picked plans");
		expect(undrawnReason(COVERAGE, uncapped)).toBe(
			"No known cap on the picked plans",
		);
		const scored = new Map([[drawn, ["high" as const]]]);
		expect(undrawnReason({ ...COVERAGE, scored }, drawn)).toBe(
			"No Test Bench score at an effort the picked plans run",
		);
	});

	it("is last that the efforts it could show are hidden", () => {
		const hidden = { ...COVERAGE, hiddenEfforts: ["low" as const] };
		expect(undrawnReason(hidden, drawn)).toBe("Every effort hidden");
	});

	it("is said once for the models that share it, and never for a drawn one", () => {
		expect(
			undrawnLines({ ...COVERAGE, plans: [] }, [drawn, unplanned], NO_LINES),
		).toEqual([
			`Not in the picked plans: ${familyName(drawn)}, ${familyName(unplanned)}.`,
		]);
		expect(undrawnLines(COVERAGE, [drawn], linesFor(drawn))).toEqual([]);
	});
});

describe("why a chart draws nothing for a plan", () => {
	const runsIt = { families: [drawn] };
	const others = [
		plan("elsewhere", { families: [unplanned] }),
		plan("sizeless", { ...runsIt, reportedCap: null }),
		plan("shallow", {
			...runsIt,
			reportedCap: reported({ [drawn]: 100 }),
			maxEffortByFamily: { [drawn]: "minimal" },
		}),
	];
	const coverage: Coverage = {
		...COVERAGE,
		plans: [picked, ...others].map((one) => planValue(one, [])),
	};

	it("names each plan without a line beside its reason", () => {
		expect(undrawnLines(coverage, [drawn], linesFor(drawn))).toEqual([
			"Can't run any picked model: elsewhere.",
			"No known cap: sizeless.",
			"Nothing to draw: shallow.",
		]);
	});

	it("leaves it to the models when the chart draws none", () => {
		expect(undrawnLines(coverage, [unscored], NO_LINES)).toEqual([
			`No Test Bench score: ${familyName(unscored)}.`,
		]);
	});
});

/** The models a line draws with these plans picked, and none of them hidden. */
function drawnWith(benchmark: BenchmarkId, picks: readonly Plan[]) {
	const view = parseViewSearch({
		benchmark,
		plans: picks.map(({ id }) => id),
		families: COVERED_FAMILIES,
		hideReasoning: [],
	});
	const chart = viewPlot(view).charts["cost-vs-score"];
	const lines = chart.kind === "draws" ? chart.drawn : [];
	return new Set(lines.map(({ modelId }) => modelId));
}

/** Every plan, then each one alone. */
const PICKS = [plans, ...plans.map((one) => [one])];

it.each(BENCHMARK_IDS)(
	"gives a reason for exactly the models no line draws on %s",
	(benchmark) => {
		for (const picks of PICKS) {
			const lines = drawnWith(benchmark, picks);
			const coverage = chartCoverage(benchmark, picks, []);
			const unexplained = COVERED_FAMILIES.filter(
				(family) => undrawnReason(coverage, family) === null,
			);
			expect(new Set(unexplained)).toEqual(lines);
		}
	},
);
