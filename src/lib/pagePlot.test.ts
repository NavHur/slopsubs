import { describe, expect, it } from "vite-plus/test";
import { timedSeries } from "#/components/chart/tradeoffScene";
import type { FamilyId } from "#/domain/model";
import { linePoints, type ValuePoint } from "#/domain/value";
import { pagePlot } from "./pagePlot";
import { parseViewSearch, type ViewSearch } from "./view";

/** What the page plots for a link with this search. */
const plotOf = (search: Partial<ViewSearch>) =>
	pagePlot(parseViewSearch(search));

const isApi = (p: { pricing: ValuePoint["pricing"] }) =>
	p.pricing.kind === "api";

/** The families that draw a line under the pricings `keep` picks. */
function familiesWhere(
	points: readonly ValuePoint[],
	keep: (p: ValuePoint) => boolean,
): Set<FamilyId> {
	return new Set(points.filter(keep).map((p) => p.benchmark.family));
}

describe("pagePlot on a link with no query string", () => {
	const plot = plotOf({});
	const points = linePoints(plot.series);

	it("draws plan lines for the checked plans and API lines for their families only", () => {
		const planIds = new Set(
			points.flatMap((p) =>
				p.pricing.kind === "plan" ? [p.pricing.plan.id] : [],
			),
		);
		expect([...planIds].every((id) => plot.checkedPlans.includes(id))).toBe(
			true,
		);
		const planFamilies = familiesWhere(points, (p) => !isApi(p));
		const apiFamilies = familiesWhere(points, isApi);
		expect(apiFamilies.size).toBeGreaterThan(0);
		expect([...apiFamilies].filter((f) => !planFamilies.has(f))).toEqual([]);
		expect([...planFamilies].every((f) => plot.shownFamilies.includes(f))).toBe(
			true,
		);
	});

	it("hides the non-reasoning variants, as the Models panel does by default", () => {
		expect(plot.hiddenEfforts).toEqual(["none"]);
		expect(points.filter((p) => p.benchmark.effort === "none")).toEqual([]);
		const shown = linePoints(plotOf({ hideReasoning: [] }).series);
		expect(shown.some((p) => p.benchmark.effort === "none")).toBe(true);
	});

	it("draws each pricing in one style on every line, as the side panel shows it", () => {
		expect(plot.pricings.size).toBeGreaterThan(1);
		for (const s of plot.series) {
			expect(plot.pricings.get(s.pricing.id)).toEqual(s.pricing);
		}
	});

	it("ranks API rows only for the models a checked plan draws", () => {
		const planFamilies = familiesWhere(points, (p) => !isApi(p));
		const apiRows = plot.costRows.filter(isApi);
		expect(apiRows.length).toBeGreaterThan(0);
		expect(apiRows.filter((r) => !planFamilies.has(r.family))).toEqual([]);
	});

	it("counts tasks per week for plans only", () => {
		const tasksPlans = plot.planTasks.map((t) => t.plan.id);
		expect(tasksPlans.length).toBeGreaterThan(0);
		expect(tasksPlans.every((id) => plot.checkedPlans.includes(id))).toBe(true);
	});

	it("leaves no chart empty", () => {
		expect(plot.empty).toEqual({
			"cost-vs-score": null,
			tradeoffs: null,
			"tasks-per-week": null,
			"ranked-cost": null,
		});
	});
});

describe("pagePlot on a link that picks one plan and one model", () => {
	const plot = plotOf({
		plans: ["claude-pro"],
		families: ["claude-sonnet-5-5"],
	});
	const points = linePoints(plot.series);

	it("draws only that plan's line and that model's API line", () => {
		expect(plot.checkedPlans).toEqual(["claude-pro"]);
		expect(plot.shownFamilies).toEqual(["claude-sonnet-5-5"]);
		expect(new Set(plot.series.map((s) => s.pricing.id))).toEqual(
			new Set(["claude-pro", "api"]),
		);
		expect(new Set(points.map((p) => p.benchmark.family))).toEqual(
			new Set(["claude-sonnet-5-5"]),
		);
		expect([...plot.pricings.keys()].sort()).toEqual(["api", "claude-pro"]);
		expect(new Set(plot.costRows.map((r) => r.family))).toEqual(
			new Set(["claude-sonnet-5-5"]),
		);
	});
});

describe("pagePlot with API prices off", () => {
	it("draws no API line or row", () => {
		const plot = plotOf({ api: false });
		const points = linePoints(plot.series);
		expect(points.filter(isApi)).toEqual([]);
		expect(plot.costRows.filter(isApi)).toEqual([]);
		expect(points.length).toBeGreaterThan(0);
	});
});

describe("pagePlot with no plan checked", () => {
	const plot = plotOf({ plans: [], api: true });

	it("draws no API line, since none has a plan line to compare with", () => {
		expect(plot.series).toEqual([]);
		expect(plot.costRows).toEqual([]);
	});

	it("asks for a plan on the plotted charts", () => {
		const checkAPlan =
			"Nothing to plot. Check a plan to compare it with API prices.";
		expect(plot.empty["cost-vs-score"]).toBe(checkAPlan);
		expect(plot.empty.tradeoffs).toBe(checkAPlan);
	});

	it("asks only for a plan to fill the ranking, not for API prices", () => {
		const reason = plot.empty["ranked-cost"];
		expect(reason).toMatch(/check a plan/i);
		expect(reason).not.toMatch(/API/i);
	});
});

describe("pagePlot with plans checked and no model picked", () => {
	const plot = plotOf({ families: [] });

	it("tells the visitor to pick a model, not to check a plan", () => {
		expect(plot.checkedPlans.length).toBeGreaterThan(0);
		for (const chart of [
			"cost-vs-score",
			"tradeoffs",
			"ranked-cost",
		] as const) {
			expect(plot.empty[chart]).toContain("Pick a model");
			expect(plot.empty[chart]).not.toMatch(/check a plan/i);
		}
		expect(plot.empty["tasks-per-week"]).toBe(
			"No selected plan has a known cap for these models.",
		);
	});
});

describe("pagePlot on a benchmark that never times its tasks", () => {
	const plot = plotOf({ benchmark: "frontiercode" });

	it("plots cost and score but explains the empty trade-off chart", () => {
		expect(plot.series.length).toBeGreaterThan(0);
		expect(timedSeries(plot.series)).toEqual([]);
		expect(plot.pricings.size).toBeGreaterThan(0);
		expect(plot.empty["cost-vs-score"]).toBeNull();
		expect(plot.empty.tradeoffs).toBe(
			"No plotted model has a time per task on FrontierCode 2.0. Pick another benchmark to weigh time too.",
		);
	});
});
