// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { BENCHMARK_IDS } from "#/domain/enums";
import type { FamilyId } from "#/domain/model";
import { pagePlot } from "#/lib/pagePlot";
import { COVERED_FAMILIES, parseViewSearch } from "#/lib/view";
import { type Coverage, FamilyList } from "./FamilyList";
import { benchmarkCoverage } from "./page/coverage";

afterEach(cleanup);

function renderList(coverage: Coverage) {
	render(
		<FamilyList
			selected={[]}
			filters={null}
			isDefault
			coverage={coverage}
			onSelect={() => undefined}
			onReset={() => undefined}
			onReveal={() => undefined}
		/>,
	);
}

/** The text of `family`'s row: the lists follow COVERED_FAMILIES. */
function noteOn(family: FamilyId) {
	const index = COVERED_FAMILIES.indexOf(family);
	return screen.getAllByRole("listitem")[index].textContent;
}

it("says whether a model that plots nothing lacks a score or a cost", () => {
	const [plotted, uncosted, unscored] = COVERED_FAMILIES;
	renderList({
		benchmarkName: "Test Bench",
		scored: new Set([plotted, uncosted]),
		plotted: new Set([plotted]),
	});
	expect(noteOn(plotted)).not.toContain("No Test Bench");
	expect(noteOn(uncosted)).toContain("No Test Bench cost");
	expect(noteOn(unscored)).toContain("No Test Bench score");
});

it.each(BENCHMARK_IDS)(
	"leaves no note on %s for a model some chart line draws",
	(benchmark) => {
		const { charts } = pagePlot(
			parseViewSearch({
				benchmark,
				plans: plans.map((plan) => plan.id),
				families: COVERED_FAMILIES,
				hideReasoning: [],
			}),
		);
		const chart = charts["cost-vs-score"];
		const drawn = chart.kind === "draws" ? chart.drawn : [];
		const { plotted } = benchmarkCoverage(benchmark);
		expect(drawn.length).toBeGreaterThan(0);
		expect(drawn.filter((line) => !plotted.has(line.modelId))).toEqual([]);
	},
);
