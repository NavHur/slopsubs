import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import { linePoints, type ValuePoint } from "#/domain/value";
import { type ChartPlot, type PagePlot, pagePlot } from "./pagePlot";
import { parseViewSearch, type ViewSearch } from "./view";

/** What the page plots for a link with this search. */
const plotOf = (search: Partial<ViewSearch>) =>
	pagePlot(parseViewSearch(search));

/** What a chart draws; nothing when it is empty. */
const drawnOf = <Item>(chart: ChartPlot<Item>): readonly Item[] =>
	chart.kind === "draws" ? chart.drawn : [];

/** The plot's lines, as the cost and score chart draws them. */
const linesOf = (plot: PagePlot) => drawnOf(plot.charts["cost-vs-score"]);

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
	const points = linePoints(linesOf(plot));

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
		const shown = linePoints(linesOf(plotOf({ hideReasoning: [] })));
		expect(shown.some((p) => p.benchmark.effort === "none")).toBe(true);
	});

	const remaining = ["high", "low", "medium", "xhigh"];
	const allEfforts = [...remaining, "minimal"].sort();
	it.each([
		["google-ai-pro", remaining],
		["google-ai-pro-deal-4-99", remaining],
		["google-ai-pro-deal-9-99", remaining],
		["google-ai-ultra-5x", remaining],
		["google-ai-ultra-20x", remaining],
		["copilot-pro", allEfforts],
		["copilot-pro-plus", allEfforts],
		["copilot-max", allEfforts],
	] as const)(
		"shows the served Helium efforts for %s and respects hidden efforts",
		(plan, expected) => {
			const helium = { plans: [plan], families: ["gemini-helium"] };
			const pointsOf = (hideReasoning: ViewSearch["hideReasoning"]) =>
				linePoints(linesOf(plotOf({ ...helium, hideReasoning })));
			const efforts = (
				points: ReturnType<typeof pointsOf>,
				kind: ValuePoint["pricing"]["kind"],
			) =>
				points
					.filter((p) => p.pricing.kind === kind)
					.map((p) => p.benchmark.effort)
					.sort();
			const visible = pointsOf([]);
			expect(efforts(visible, "plan")).toEqual(expected);
			expect(efforts(visible, "api")).toEqual(allEfforts);

			const hidden = pointsOf(["minimal"]);
			expect(efforts(hidden, "plan")).toEqual(remaining);
			expect(efforts(hidden, "api")).toEqual(remaining);
		},
	);

	it("draws each pricing in one style on every line, as the side panel shows it", () => {
		expect(plot.pricings.size).toBeGreaterThan(1);
		for (const s of linesOf(plot)) {
			expect(plot.pricings.get(s.pricing.id)).toEqual(s.pricing);
		}
	});

	it("ranks API rows only for the models a checked plan draws", () => {
		const planFamilies = familiesWhere(points, (p) => !isApi(p));
		const apiRows = drawnOf(plot.charts["ranked-cost"]).filter(isApi);
		expect(apiRows.length).toBeGreaterThan(0);
		expect(apiRows.filter((r) => !planFamilies.has(r.family))).toEqual([]);
	});

	it("counts tasks per week for plans only", () => {
		const tasksPlans = drawnOf(plot.charts["tasks-per-week"]).map(
			(t) => t.plan.id,
		);
		expect(tasksPlans.length).toBeGreaterThan(0);
		expect(tasksPlans.every((id) => plot.checkedPlans.includes(id))).toBe(true);
	});

	it("leaves no chart empty", () => {
		const kinds = Object.values(plot.charts).map((chart) => chart.kind);
		expect(kinds).toEqual(["draws", "draws", "draws", "draws"]);
	});

	it("draws each plotted line's timed points on the trade-off chart", () => {
		const timed = drawnOf(plot.charts.tradeoffs);
		const expected = linesOf(plot)
			.map((s) => ({
				...s,
				points: s.points
					.filter((p) => p.benchmark.secondsPerTask !== null)
					.map((p) => ({ ...p, secondsPerTask: p.benchmark.secondsPerTask })),
			}))
			.filter((s) => s.points.length > 0);
		expect(expected.length).toBeGreaterThan(0);
		expect(timed).toEqual(expected);
	});
});

describe("pagePlot on a link that picks one plan and one model", () => {
	const plot = plotOf({
		plans: ["claude-pro"],
		families: ["claude-sonnet-5-6"],
	});
	const points = linePoints(linesOf(plot));

	it("draws only that plan's line and that model's API line", () => {
		expect(plot.checkedPlans).toEqual(["claude-pro"]);
		expect(plot.shownFamilies).toEqual(["claude-sonnet-5-6"]);
		expect(new Set(linesOf(plot).map((s) => s.pricing.id))).toEqual(
			new Set(["claude-pro", "api"]),
		);
		expect(new Set(points.map((p) => p.benchmark.family))).toEqual(
			new Set(["claude-sonnet-5-6"]),
		);
		expect([...plot.pricings.keys()].sort()).toEqual(["api", "claude-pro"]);
		expect(
			new Set(drawnOf(plot.charts["ranked-cost"]).map((r) => r.family)),
		).toEqual(new Set(["claude-sonnet-5-6"]));
	});
});

describe("pagePlot with API prices off", () => {
	it("draws no API line or row", () => {
		const plot = plotOf({ api: false });
		const points = linePoints(linesOf(plot));
		expect(points.filter(isApi)).toEqual([]);
		expect(drawnOf(plot.charts["ranked-cost"]).filter(isApi)).toEqual([]);
		expect(points.length).toBeGreaterThan(0);
	});
});

describe("pagePlot with no plan checked", () => {
	const plot = plotOf({ plans: [], api: true });
	const { charts } = plot;

	it("draws no API line, since none has a plan line to compare with", () => {
		expect(linesOf(plot)).toEqual([]);
		expect(drawnOf(charts["ranked-cost"])).toEqual([]);
	});

	it("asks for a plan on the plotted charts", () => {
		const checkAPlan = {
			kind: "empty",
			reason: "Nothing to plot. Check a plan to compare it with API prices.",
		};
		expect(charts["cost-vs-score"]).toEqual(checkAPlan);
		expect(charts.tradeoffs).toEqual(checkAPlan);
	});

	it("asks only for a plan to fill the ranking, not for API prices", () => {
		expect(charts["ranked-cost"]).toEqual({
			kind: "empty",
			reason: "Check a plan to rank its costs.",
		});
	});
});

describe("pagePlot with plans checked and no model picked", () => {
	const plot = plotOf({ families: [] });

	it("tells the visitor to pick a model, not to check a plan", () => {
		const { charts } = plot;
		expect(plot.checkedPlans.length).toBeGreaterThan(0);
		expect(charts["cost-vs-score"]).toEqual({
			kind: "empty",
			reason: "Nothing to plot. Pick a model, or measure a plan.",
		});
		expect(charts.tradeoffs).toEqual(charts["cost-vs-score"]);
		expect(charts["ranked-cost"]).toEqual({
			kind: "empty",
			reason: "Nothing to rank. Pick a model, or measure a plan.",
		});
		expect(charts["tasks-per-week"]).toEqual({
			kind: "empty",
			reason: "No selected plan has a known cap for these models.",
		});
	});
});

describe("pagePlot on a benchmark that never times its tasks", () => {
	const plot = plotOf({ benchmark: "frontiercode" });

	it("plots cost and score but explains the empty trade-off chart", () => {
		expect(plot.charts["cost-vs-score"].kind).toBe("draws");
		expect(linePoints(linesOf(plot)).length).toBeGreaterThan(0);
		expect(plot.pricings.size).toBeGreaterThan(0);
		expect(plot.charts.tradeoffs).toEqual({
			kind: "empty",
			reason:
				"No plotted model has a time per task on FrontierCode 2.0 (Cognition). Pick another benchmark to weigh time too.",
		});
	});
});
