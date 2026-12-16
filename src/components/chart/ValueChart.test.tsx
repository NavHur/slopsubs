// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { scaleLinear } from "d3-scale";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { leaderboards, plans } from "#/data";
import type { ValueLine, ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { buildSeries, type Series } from "#/lib/series";
import { useChartFocus } from "./chartFocus";
import { SeriesLine } from "./ChartParts";
import { markerPath, textWidth } from "./geometry";
import { ValueChart } from "./ValueChart";

const size = vi.hoisted(() => ({ width: 960, height: 620 }));
vi.mock("./useChartRef", () => ({
	useChartRef: () => ({
		ref: () => {},
		element: { current: null },
		size,
	}),
}));

afterEach(cleanup);

const point: ValuePoint = {
	lineKey: "example@api",
	score: 40,
	costPerTaskUsd: 1,
	benchmark: {
		...leaderboards.intelligence.models[0],
		score: 40,
		costPerTaskUsd: 1,
	},
	pricing: { kind: "api" },
};
const benchmark = BENCHMARK_VIEWS.intelligence;

/** The lines through `points`, each point on the line its key names. */
function seriesThrough(points: readonly ValuePoint[]) {
	const lines = [...Map.groupBy(points, (p) => p.lineKey).values()].flatMap(
		([first, ...rest]): ValueLine[] =>
			first
				? [
						{
							key: first.lineKey,
							family: first.benchmark.family,
							pricing: first.pricing,
							points: [first, ...rest],
						},
					]
				: [],
	);
	return buildSeries(lines);
}

/** The chart's series through `points`, which must hold one. */
function drawnThrough(
	points: readonly ValuePoint[],
): NonEmptyReadonlyArray<Series> {
	const [first, ...rest] = seriesThrough(points);
	if (!first) throw new Error("a chart draws at least one series");
	return [first, ...rest];
}

function chart(points: ValuePoint[], labels = true, pareto = false) {
	return renderToStaticMarkup(
		<ValueChart
			series={drawnThrough(points)}
			scale="log"
			showPareto={pareto}
			showLabels={labels}
			benchmark={benchmark}
		/>,
	);
}

/** An API point of the nth family in the fixture, own series and benchmark. */
function apiPoint(n: number, score: number, costPerTaskUsd: number) {
	const { models } = leaderboards.intelligence;
	const family = [...new Set(models.map((m) => m.family))][n];
	const model = models.find((m) => m.family === family);
	if (!model) throw new Error(`fixture needs ${n + 1} families`);
	return {
		lineKey: `${family}@api`,
		score,
		costPerTaskUsd,
		benchmark: { ...model, score, costPerTaskUsd },
		pricing: { kind: "api" },
	} satisfies ValuePoint;
}

function indexOfLabel(html: string, label: string) {
	const index = html.indexOf(`aria-label="${label}`);
	if (index < 0) throw new Error(`no element labelled ${label}`);
	return index;
}

const pointLabelOf = (p: ValuePoint) =>
	`${familyName(p.benchmark.family)} · API, ${p.benchmark.effortLabel},`;

const OPACITY = /opacity="([\d.]+)"/g;
const opacitiesIn = (html: string) =>
	[...html.matchAll(OPACITY)].map((m) => Number(m[1]));

const TAG = /<(\/?)[a-zA-Z][^\s>/]*([^>]*?)(\/?)>/g;
const OWN_OPACITY = / opacity="([\d.]+)"/;

/** The opacity of each element still open at the end of `html`; 1 if unset. */
function openOpacities(html: string) {
	const open: number[] = [];
	for (const [, closing, attrs, selfClosing] of html.matchAll(TAG)) {
		if (closing) open.pop();
		else if (!selfClosing)
			open.push(Number(attrs.match(OWN_OPACITY)?.[1] ?? 1));
	}
	return open;
}

/** The opacities among them that fade. */
const fading = (opacities: readonly number[]) => opacities.filter((o) => o < 1);

const product = (factors: readonly number[]) =>
	factors.reduce((acc, factor) => acc * factor, 1);

/** The markup before each point's `<g>`, found by the point's aria-label. */
const beforePoint = (html: string, p: ValuePoint) =>
	html.slice(0, indexOfLabel(html, pointLabelOf(p)));

/** The markup before the path of the series whose first point is `p`. */
function beforeLine(html: string, p: ValuePoint) {
	const before = beforePoint(html, p);
	return before.slice(0, before.lastIndexOf("<path d="));
}

/** What a user sees of each point: its open ancestors' opacities multiplied. */
function pointOpacities(html: string, points: readonly ValuePoint[]) {
	return points.map((p) => product(openOpacities(beforePoint(html, p))));
}

/** The same for each series' line, not counting the path's own opacity. */
function lineOpacities(html: string, firstPoints: readonly ValuePoint[]) {
	return firstPoints.map((p) => product(openOpacities(beforeLine(html, p))));
}

/** Each point's model tag, whose opacity follows its aria-label. */
function tagOpacities(html: string, points: readonly ValuePoint[]) {
	return points.map((p) => {
		const label = `Highlight ${familyName(p.benchmark.family)}`;
		return opacitiesIn(html.slice(indexOfLabel(html, label)))[0];
	});
}

describe("ValueChart", () => {
	it("keeps intermediate log prices on a narrow phone", () => {
		size.width = 345;
		const html = chart([apiPoint(0, 30, 0.014), apiPoint(1, 50, 7.2)]);
		expect(
			[...html.matchAll(/>(\$[\d.]+)</g)].map((match) => match[1]),
		).toEqual(["$0.01", "$0.03", "$0.1", "$0.3", "$1", "$3", "$10"]);
	});
	it.each([390, 960])("names the model and benchmark at width %s", (width) => {
		size.width = width;
		const html = chart([point]);
		expect(html).toContain(`data-chart-width="${width}"`);
		expect(html).toContain("Effective cost per task versus Intelligence index");
		expect(html).toContain(familyName(point.benchmark.family));
	});
	it("fades all but the frontier's points, and tags off it, while the Pareto line shows", () => {
		size.width = 960;
		const pricier: ValuePoint = {
			...point,
			score: 35,
			costPerTaskUsd: 3,
			benchmark: {
				...point.benchmark,
				id: `${point.benchmark.id}-pricier`,
				effortLabel: "Pricier effort",
				score: 35,
				costPerTaskUsd: 3,
			},
		};
		const dominated = apiPoint(1, 30, 2);
		const points = [point, pricier, dominated];
		const off = chart(points, true, false);
		expect(pointOpacities(off, points)).toEqual([1, 1, 1]);
		expect(lineOpacities(off, [point, dominated])).toEqual([1, 1]);
		expect(tagOpacities(off, [point, dominated])).toEqual([1, 1]);
		const on = chart(points, true, true);
		expect(pointOpacities(on, points)).toEqual([1, 0.15, 0.15]);
		expect(lineOpacities(on, [point, dominated])).toEqual([0.15, 0.15]);
		expect(tagOpacities(on, [point, dominated])).toEqual([1, 0.25]);
	});
	it("lights every point tied with a frontier vertex, and fades a dominated one", () => {
		size.width = 960;
		const twin = apiPoint(1, 40, 1);
		const dominated = apiPoint(2, 30, 2);
		const points = [point, twin, dominated];
		const html = chart(points, true, true);
		expect(pointOpacities(html, points)).toEqual([1, 1, 0.15]);
		expect(tagOpacities(html, points)).toEqual([1, 1, 0.25]);
	});
});

/** `p` on a subscription plan's line instead of its API line. */
function onPlan(p: ValuePoint): ValuePoint {
	const [plan] = plans;
	if (!plan) throw new Error("fixture needs a plan");
	return {
		...p,
		lineKey: `${p.benchmark.family}@${plan.id}`,
		pricing: {
			kind: "plan",
			plan,
			allowance: {
				apiUsd: 50,
				capApiUsd: 100,
				basis: "estimated",
				source: "estimate",
				by: "Theo",
				share: 0.5,
				fillsFaster: null,
			},
			valueMultiple: 30,
		},
	};
}

describe("ValueChart, linear scale", () => {
	const second = apiPoint(0, 50, 0.6);
	const plan = [
		onPlan(apiPoint(0, 30, 0.1)),
		onPlan({
			...second,
			benchmark: {
				...second.benchmark,
				id: second.benchmark.id + "-high",
				effortLabel: "High",
			},
		}),
	];
	const near = apiPoint(0, 35, 0.5);
	const far: ValuePoint = {
		...apiPoint(0, 60, 20),
		benchmark: {
			...near.benchmark,
			id: `${near.benchmark.id}-far`,
			effortLabel: "Far effort",
		},
	};
	const points = [...plan, near, far];
	const OFF_SCALE = "API prices continue off scale →";
	const mount = (scale: "log" | "linear") =>
		render(
			<ValueChart
				series={drawnThrough(points)}
				scale={scale}
				showPareto
				showLabels
				benchmark={benchmark}
			/>,
		);

	it("stacks the note above a long title on narrow phones", () => {
		size.width = 288;
		const science = BENCHMARK_VIEWS["terminal-bench-science"];
		render(
			<ValueChart
				series={drawnThrough(points)}
				scale="linear"
				showPareto
				showLabels
				benchmark={science}
			/>,
		);
		expect(
			Number(screen.getByText("API off scale →").getAttribute("y")),
		).toBeLessThan(
			Number(screen.getByText(science.axisLabel).getAttribute("y")),
		);
	});
	it("fits the rounded edge price inside a phone", () => {
		size.width = 358;
		render(
			<ValueChart
				series={drawnThrough([onPlan(apiPoint(0, 30, 0.009))])}
				scale="linear"
				showPareto
				showLabels
				benchmark={benchmark}
			/>,
		);
		const tick = screen.getByText("$0.01");
		expect(
			Number(tick.getAttribute("x")) + textWidth("$0.01") / 2,
		).toBeLessThanOrEqual(size.width);
	});
	it("leaves API points past the plan lines' span out of reach, and says so once", () => {
		size.width = 960;
		const view = mount("linear");
		const html = view.container.innerHTML;
		expect(html.split(OFF_SCALE)).toHaveLength(2);
		expect(screen.getAllByRole("button", { name: /· API,/ })).toHaveLength(1);
		expect(
			screen.queryByRole("button", {
				name: new RegExp(`^${pointLabelOf(far)}`),
			}),
		).toBeNull();
	});

	it("starts each model's tag line inside the plot", () => {
		size.width = 960;
		mount("linear");
		const plotRight = 960 - 180;
		const leader = tag(near).querySelector("line");
		expect(Number(leader?.getAttribute("x1"))).toBeLessThanOrEqual(
			plotRight + 6,
		);
	});

	it("shows every point on the log scale, with no note", () => {
		size.width = 960;
		const view = mount("log");
		expect(view.container.innerHTML).not.toContain(OFF_SCALE);
		expect(screen.getAllByRole("button", { name: /· API,/ })).toHaveLength(2);
	});
});

/** The chart mounted in a document, so its labels and points take events. */
function mountChart(points: ValuePoint[]) {
	const chartOf = (shown: ValuePoint[]) => (
		<ValueChart
			series={drawnThrough(shown)}
			scale="log"
			showPareto={false}
			showLabels
			benchmark={benchmark}
		/>
	);
	const view = render(chartOf(points));
	return {
		html: () => view.container.innerHTML,
		replot: (shown: ValuePoint[]) => view.rerender(chartOf(shown)),
	};
}

const tag = (p: ValuePoint) =>
	screen.getByRole("button", {
		name: `Highlight ${familyName(p.benchmark.family)}`,
	});
const pointButton = (p: ValuePoint) =>
	screen.getByRole("button", { name: new RegExp(`^${pointLabelOf(p)}`) });
const escape = () => fireEvent.keyDown(window, { key: "Escape" });

describe("ValueChart, singling out", () => {
	const other = apiPoint(1, 30, 2);
	const third = apiPoint(2, 20, 3);
	const points = [point, other, third];

	it("fades a dimmed series as one group, so its hollow marker hides the line", () => {
		size.width = 960;
		const { html } = mountChart(points);
		fireEvent.mouseEnter(tag(other));
		expect(pointOpacities(html(), points)).toEqual([0.15, 1, 0.15]);
		expect(lineOpacities(html(), [point])).toEqual([0.15]);
		expect(fading(openOpacities(beforePoint(html(), point)))).toEqual([0.15]);
		expect(fading(openOpacities(beforeLine(html(), point)))).toEqual([0.15]);
		expect(tagOpacities(html(), points)).toEqual([0.25, 1, 0.25]);
	});

	it("keeps a pinned point's model and a compared one lit, then peels Escape off in layers", () => {
		size.width = 960;
		const { html } = mountChart(points);
		fireEvent.click(tag(third));
		fireEvent.click(pointButton(point));
		fireEvent.mouseEnter(pointButton(other));
		expect(pointOpacities(html(), points)).toEqual([1, 1, 0.15]);
		expect(tagOpacities(html(), points)).toEqual([1, 1, 0.25]);
		escape();
		expect(tagOpacities(html(), points)).toEqual([0.25, 0.25, 1]);
		expect(tag(third).getAttribute("aria-pressed")).toBe("true");
		escape();
		expect(tagOpacities(html(), points)).toEqual([1, 1, 1]);
		expect(tag(third).getAttribute("aria-pressed")).toBe("false");
	});

	it("drops a pin whose model leaves the chart", () => {
		size.width = 960;
		const chart = mountChart(points);
		fireEvent.click(tag(third));
		chart.replot([point, other]);
		chart.replot(points);
		expect(tagOpacities(chart.html(), points)).toEqual([1, 1, 1]);
	});
});

/** One series with its focus, as the chart draws it. */
function Line({ series }: { series: ReturnType<typeof buildSeries>[number] }) {
	const focus = useChartFocus({ current: null }, series.points);
	const x = scaleLinear().domain([0, 2]).range([0, 200]);
	const y = scaleLinear().domain([0, 80]).range([400, 0]);
	return (
		<svg>
			<SeriesLine
				series={series}
				x={x}
				y={y}
				focus={focus}
				benchmark={benchmark}
			/>
		</svg>
	);
}

describe("SeriesLine", () => {
	it("draws a lit series at full opacity", () => {
		const html = renderToStaticMarkup(
			<Line series={seriesThrough([point])[0]} />,
		);
		expect(pointOpacities(html, [point])).toEqual([1]);
		expect(lineOpacities(html, [point])).toEqual([1]);
	});
	it.each(["api", "plan", "estimated"] as const)(
		"keeps marker style and shown size for %s",
		(footing) => {
			const isApi = footing === "api";
			const built = seriesThrough([point])[0];
			const marker = isApi ? built.pricing.marker : "diamond";
			const series = {
				...built,
				pricing: { ...built.pricing, footing, marker },
			} as typeof built;
			const x = scaleLinear().domain([0, 2]).range([0, 200]);
			const y = scaleLinear().domain([0, 80]).range([400, 0]);
			const view = render(<Line series={series} />);
			fireEvent.mouseEnter(view.getByRole("button"));
			const html = view.container.innerHTML;
			expect(view.getByRole("button").getAttribute("tabindex")).toBe("0");
			expect(html).toContain(
				`d="${markerPath(series.pricing.marker, x(1), y(40), 6)}"`,
			);
			const button = view.getByRole("button");
			expect(button.querySelector("path[stroke]")?.getAttribute("fill")).toBe(
				{ api: "var(--bg)", plan: series.color, estimated: "none" }[footing],
			);
			if (footing === "estimated") {
				expect(
					button.querySelector("path[clip-path]")?.getAttribute("fill"),
				).toBe(series.color);
				expect(button.querySelector("rect")?.getAttribute("width")).toBe("0.5");
			}
			expect(html.includes('stroke-dasharray="3 4"')).toBe(isApi);
		},
	);
});
