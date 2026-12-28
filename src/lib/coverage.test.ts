import { describe, expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import type { Plan } from "#/domain/model";
import { plan, reported } from "#/domain/recommend-test-fixtures";
import { planValue } from "#/domain/value";
import {
	type Coverage,
	chartCoverage,
	undrawnLines,
	undrawnReason,
} from "./coverage";
import { COVERED_FAMILIES, familyName } from "./families";
import { pagePlot } from "./pagePlot";
import { parseViewSearch } from "./view";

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

describe("why a chart draws nothing for a model", () => {
	it("says which model has no time on a chart that weighs time", () => {
		expect(undrawnLines(COVERAGE, [drawn], new Set())).toEqual([
			`No time per task on Test Bench: ${familyName(drawn)}.`,
		]);
		expect(undrawnLines(COVERAGE, [drawn], new Set([drawn]))).toEqual([]);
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
			undrawnLines({ ...COVERAGE, plans: [] }, [drawn, unplanned]),
		).toEqual([
			`Not in the picked plans: ${familyName(drawn)}, ${familyName(unplanned)}.`,
		]);
		expect(undrawnLines(COVERAGE, [drawn])).toEqual([]);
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
	const chart = pagePlot(view).charts["cost-vs-score"];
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
