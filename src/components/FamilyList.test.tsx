// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { leaderboards, plans } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import type { FamilyId } from "#/domain/model";
import { familyName } from "#/lib/families";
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

/** The text of `family`'s row, its note included. */
function rowText(family: FamilyId) {
	const title = `${familyName(family)} · `;
	return screen
		.getAllByRole("button")
		.find((button) => button.title.startsWith(title))?.textContent;
}

it("says whether a model that plots nothing lacks a score or a cost", () => {
	const [plottable, uncosted, unscored] = COVERED_FAMILIES;
	renderList({
		benchmarkName: "Test Bench",
		scored: new Map([
			[plottable, "plottable"],
			[uncosted, "uncosted"],
		]),
	});
	expect(rowText(plottable)).not.toContain("No Test Bench");
	expect(rowText(uncosted)).toContain("No Test Bench cost");
	expect(rowText(unscored)).toContain("No Test Bench score");
});

/** The note the shipped leaderboard calls for on `family`'s row, if any. */
function expectedNote(benchmark: BenchmarkId, family: FamilyId) {
	const points = leaderboards[benchmark].models.filter(
		(point) => point.family === family && point.score !== null,
	);
	if (points.length === 0) return "score";
	return points.some((point) => point.costPerTaskUsd !== null) ? null : "cost";
}

it.each(BENCHMARK_IDS)(
	"notes on %s what the shipped data lacks for each model",
	(benchmark) => {
		const coverage = benchmarkCoverage(benchmark);
		renderList(coverage);
		const prefix = `No ${coverage.benchmarkName} `;
		const shown = COVERED_FAMILIES.map((family) => [
			family,
			rowText(family)?.split(prefix)[1] ?? null,
		]);
		expect(shown).toEqual(
			COVERED_FAMILIES.map((family) => [
				family,
				expectedNote(benchmark, family),
			]),
		);
	},
);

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
		const coverage = benchmarkCoverage(benchmark);
		renderList(coverage);
		const note = `No ${coverage.benchmarkName} `;
		expect(drawn.length).toBeGreaterThan(0);
		const missingOrNoted = drawn.filter((line) => {
			const text = rowText(line.modelId);
			return text === undefined || text.includes(note);
		});
		expect(missingOrNoted).toEqual([]);
	},
);
