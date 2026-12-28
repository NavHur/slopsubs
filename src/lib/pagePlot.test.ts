import { describe, expect, it } from "vite-plus/test";
import { REASONING_LEVELS } from "#/domain/enums";
import type { FamilyId } from "#/domain/model";
import { linePoints, type ValuePoint } from "#/domain/value";
import { costEveryRun } from "./costFixtures";
import { type ChartPlot, drawnIn, type PagePlot } from "./pagePlot";
import { parseViewSearch, type ViewSearch } from "./view";
import { comparedIn, viewPlot } from "./viewPlotFixture";

/** What the page plots for a link with this search. */
function plotOf(search: Partial<ViewSearch>) {
	return viewPlot(parseViewSearch(search));
}

/** What a chart draws; nothing when it is empty. */
function drawnOf<Item>(chart: ChartPlot<Item>): readonly Item[] {
	return chart.kind === "draws" ? chart.drawn : [];
}

/** The plot's lines, as the cost and score chart draws them. */
function linesOf(plot: PagePlot) {
	return drawnOf(plot.charts["cost-vs-score"]);
}

function isApi(p: { pricing: ValuePoint["pricing"] }) {
	return p.pricing.kind === "api";
}

/** The families that draw a line under the pricings `keep` picks. */
function familiesWhere(
	points: readonly ValuePoint[],
	keep: (p: ValuePoint) => boolean,
): Set<FamilyId> {
	return new Set(points.filter(keep).map((p) => p.benchmark.family));
}

function timedOnly(points: readonly ValuePoint[]) {
	const timed = [];
	for (const p of points) {
		const { secondsPerTask } = p.benchmark;
		if (secondsPerTask !== null) timed.push({ ...p, secondsPerTask });
	}
	return timed;
}

/** Each line cut to its timed points; a line with none is left out. */
function timedLines(lines: ReturnType<typeof linesOf>) {
	return lines.flatMap((s) => {
		const timed = timedOnly(s.points);
		return timed.length > 0 ? [{ ...s, points: timed }] : [];
	});
}

costEveryRun();

const compared = comparedIn(parseViewSearch({}));
const defaultPlot = plotOf({});
const defaultPoints = linePoints(linesOf(defaultPlot));

const remaining = ["high", "low", "medium", "xhigh"];
const allEfforts = [...remaining, "minimal"].toSorted();
describe("pagePlot's served efforts", () => {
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
			function pointsOf(hideReasoning: ViewSearch["hideReasoning"]) {
				return linePoints(linesOf(plotOf({ ...helium, hideReasoning })));
			}
			function efforts(
				shownPoints: ReturnType<typeof pointsOf>,
				kind: ValuePoint["pricing"]["kind"],
			) {
				return shownPoints
					.filter((p) => p.pricing.kind === kind)
					.map((p) => p.benchmark.effort)
					.toSorted();
			}
			const visible = pointsOf([]);
			expect(efforts(visible, "plan")).toEqual(expected);
			expect(efforts(visible, "api")).toEqual(allEfforts);

			const hidden = pointsOf(["minimal"]);
			expect(efforts(hidden, "plan")).toEqual(remaining);
			expect(efforts(hidden, "api")).toEqual(remaining);
		},
	);
});

describe("pagePlot on a link with no query string", () => {
	it("draws plan lines for the compared plans and API lines for their families only", () => {
		const planIds = new Set(
			defaultPoints.flatMap((p) =>
				p.pricing.kind === "plan" ? [p.pricing.plan.id] : [],
			),
		);
		expect([...planIds].every((id) => compared.plans.includes(id))).toBe(true);
		const planFamilies = familiesWhere(defaultPoints, (p) => !isApi(p));
		const apiFamilies = familiesWhere(defaultPoints, isApi);
		expect(apiFamilies.size).toBeGreaterThan(0);
		expect([...apiFamilies].filter((f) => !planFamilies.has(f))).toEqual([]);
		expect([...planFamilies].every((f) => compared.families.includes(f))).toBe(
			true,
		);
	});

	it("hides the non-reasoning variants, as the model list does by default", () => {
		expect(defaultPlot.hiddenEfforts).toEqual(["none"]);
		expect(defaultPoints.filter((p) => p.benchmark.effort === "none")).toEqual(
			[],
		);
		const shown = linePoints(linesOf(plotOf({ hideReasoning: [] })));
		expect(shown.some((p) => p.benchmark.effort === "none")).toBe(true);
	});

	it("draws each pricing in one style on every line, as the key shows it", () => {
		expect(defaultPlot.pricings.size).toBeGreaterThan(1);
		for (const s of linesOf(defaultPlot)) {
			expect(defaultPlot.pricings.get(s.pricing.id)).toEqual(s.pricing);
		}
	});
});

describe("the plans and models a chart has lines for", () => {
	const all = drawnIn(defaultPlot, "cost-vs-score");

	it("are the same on every chart that weighs no time", () => {
		expect(all.pricings).toEqual(new Set(defaultPlot.pricings.keys()));
		expect(all.families).toEqual(familiesWhere(defaultPoints, () => true));
		expect(drawnIn(defaultPlot, "tasks-per-week")).toEqual(all);
		expect(drawnIn(defaultPlot, "ranked-cost")).toEqual(all);
	});

	it("are the timed ones on the chart that does, none if it draws none", () => {
		const timed = drawnOf(defaultPlot.charts.tradeoffs);
		expect(drawnIn(defaultPlot, "tradeoffs").families).toEqual(
			new Set(timed.map(({ modelId }) => modelId)),
		);
		const tradeoffs = { kind: "empty", reason: "No times." } as const;
		const untimed = { ...defaultPlot.charts, tradeoffs };
		const none = drawnIn({ ...defaultPlot, charts: untimed }, "tradeoffs");
		expect([none.pricings.size, none.families.size]).toEqual([0, 0]);
	});
});

describe("pagePlot's other charts on a link with no query string", () => {
	it("ranks API rows only for the models a compared plan draws", () => {
		const planFamilies = familiesWhere(defaultPoints, (p) => !isApi(p));
		const apiRows = drawnOf(defaultPlot.charts["ranked-cost"]).filter(isApi);
		expect(apiRows.length).toBeGreaterThan(0);
		expect(apiRows.filter((r) => !planFamilies.has(r.family))).toEqual([]);
	});

	it("counts tasks per week for plans only", () => {
		const tasksPlans = drawnOf(defaultPlot.charts["tasks-per-week"]).map(
			(t) => t.plan.id,
		);
		expect(tasksPlans.length).toBeGreaterThan(0);
		expect(tasksPlans.every((id) => compared.plans.includes(id))).toBe(true);
	});

	it("leaves no chart empty", () => {
		const kinds = Object.values(defaultPlot.charts).map((chart) => chart.kind);
		expect(kinds).toEqual(["draws", "draws", "draws", "draws"]);
	});

	it("draws each plotted line's timed points on the trade-off chart", () => {
		const timed = drawnOf(defaultPlot.charts.tradeoffs);
		const expected = timedLines(linesOf(defaultPlot));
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
		expect(new Set(linesOf(plot).map((s) => s.pricing.id))).toEqual(
			new Set(["claude-pro", "api"]),
		);
		expect(new Set(points.map((p) => p.benchmark.family))).toEqual(
			new Set(["claude-sonnet-5-6"]),
		);
		expect([...plot.pricings.keys()].toSorted()).toEqual(["api", "claude-pro"]);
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

describe("pagePlot with no plan picked", () => {
	const plot = plotOf({ plans: [], api: true });
	const { charts } = plot;

	it("draws no API line, since none has a plan line to compare with", () => {
		expect(linesOf(plot)).toEqual([]);
		expect(drawnOf(charts["ranked-cost"])).toEqual([]);
	});

	it("asks for a plan on the plotted charts", () => {
		const pickAPlan = {
			kind: "empty",
			reason: "Nothing to draw. Pick a plan to compare it with API prices.",
		};
		expect(charts["cost-vs-score"]).toEqual(pickAPlan);
		expect(charts.tradeoffs).toEqual(pickAPlan);
	});

	it("asks only for a plan on the charts that need no API prices", () => {
		expect(charts["ranked-cost"]).toEqual({
			kind: "empty",
			reason: "Nothing to rank. Pick a plan to rank its costs.",
		});
		expect(charts["tasks-per-week"]).toEqual({
			kind: "empty",
			reason: "Nothing to draw. Pick a plan to count its tasks.",
		});
	});
});

describe("pagePlot with plans picked and no model", () => {
	const plot = plotOf({ families: [] });

	it("tells the visitor to pick a model, not a plan", () => {
		const { charts } = plot;
		expect(charts["cost-vs-score"]).toEqual({
			kind: "empty",
			reason: "Nothing to draw. Pick a model that the picked plans include.",
		});
		expect(charts.tradeoffs).toEqual(charts["cost-vs-score"]);
		expect(charts["ranked-cost"]).toEqual({
			kind: "empty",
			reason: "Nothing to rank. Pick a model that the picked plans include.",
		});
		expect(charts["tasks-per-week"]).toEqual(charts["cost-vs-score"]);
	});
});

it("points at each model's reason when the picked plans draw none of them", () => {
	const plot = plotOf({ hideReasoning: [...REASONING_LEVELS] });
	const { charts } = plot;
	expect(charts["tasks-per-week"]).toEqual({
		kind: "empty",
		reason: "Nothing to draw. The reason for each picked model is below.",
	});
	expect(charts["cost-vs-score"]).toEqual(charts["tasks-per-week"]);
	expect(charts["ranked-cost"]).toEqual({
		kind: "empty",
		reason: "Nothing to rank. The reason for each picked model is below.",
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
				"No plotted model has a time per task on Cognition FrontierCode 2.0. Pick another benchmark to weigh time too.",
		});
	});
});
