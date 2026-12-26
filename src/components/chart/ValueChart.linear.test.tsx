// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS, type BenchmarkView } from "#/lib/benchmarks";
import { textWidth } from "./axisLabels";
import { LABEL_COLUMN_PX } from "./geometry";
import { stubChartSize } from "./stubChartSize";
import { ValueChart } from "./ValueChart";
import {
	drawnThrough,
	apiPoint,
	pointLabelOf,
	onPlan,
	tag,
} from "./valueFixtures";

const size = { width: 960, height: 620 };
beforeEach(() => stubChartSize(size));

afterEach(cleanup);

const second = apiPoint(0, 50, 0.6);
const plan = [
	onPlan(apiPoint(0, 30, 0.1)),
	onPlan({
		...second,
		benchmark: {
			...second.benchmark,
			id: `${second.benchmark.id}-high`,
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
const OFF_SCALE = "API prices continue past this edge";
function mount(
	scale: "log" | "linear",
	shown = points,
	view: BenchmarkView = BENCHMARK_VIEWS.intelligence,
) {
	return render(
		<ValueChart
			series={drawnThrough(shown)}
			scale={scale}
			showPareto
			showLabels
			benchmark={view}
		/>,
	);
}

describe("ValueChart, linear scale", () => {
	it("stacks the note above a long title on narrow phones", () => {
		size.width = 288;
		const science = BENCHMARK_VIEWS["terminal-bench-science"];
		mount("linear", points, science);
		expect(
			Number(screen.getByText("API off scale").getAttribute("y")),
		).toBeLessThan(
			Number(screen.getByText(science.axisLabel).getAttribute("y")),
		);
	});
	it("fits the rounded edge price inside a phone", () => {
		size.width = 358;
		mount("linear", [onPlan(apiPoint(0, 30, 0.009))]);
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
});

describe("ValueChart, linear scale", () => {
	it("starts each model's tag line inside the plot", () => {
		size.width = 960;
		mount("linear");
		const plotRight = size.width - LABEL_COLUMN_PX;
		const leader = tag(near).querySelector("line");
		expect(Number(leader?.getAttribute("x1"))).toBeLessThanOrEqual(
			plotRight + 9,
		);
	});

	it("shows every point on the log scale, with no note", () => {
		size.width = 960;
		const view = mount("log");
		expect(view.container.innerHTML).not.toContain(OFF_SCALE);
		expect(screen.getAllByRole("button", { name: /· API,/ })).toHaveLength(2);
	});
});
