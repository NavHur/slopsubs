// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { ValuePoint } from "#/domain/value";
import {
	openOpacities,
	fading,
	beforePoint,
	beforeLine,
	pointOpacities,
	lineOpacities,
	tagOpacities,
} from "./markupOpacity";
import { stubChartSize } from "./stubChartSize";
import { ValueChart } from "./ValueChart";
import {
	point,
	benchmark,
	drawnThrough,
	apiPoint,
	tag,
	pointButton,
	escape,
} from "./valueFixtures";

const size = { width: 960, height: 620 };
beforeEach(() => stubChartSize(size));
afterEach(cleanup);

function chartOf(shown: ValuePoint[]) {
	return (
		<ValueChart
			series={drawnThrough(shown)}
			scale="log"
			showPareto={false}
			showLabels
			benchmark={benchmark}
		/>
	);
}

/** The chart mounted in a document, so its labels and points take events. */
function mountChart(points: ValuePoint[]) {
	const view = render(chartOf(points));
	return {
		html: () => view.container.innerHTML,
		replot: (shown: ValuePoint[]) => view.rerender(chartOf(shown)),
	};
}

/** Hovering the second model's tag fades each other series as one group. */
function expectOnlySecondLit(html: string, points: readonly ValuePoint[]) {
	expect(pointOpacities(html, points)).toEqual([0.15, 1, 0.15]);
	expect(lineOpacities(html, [point])).toEqual([0.15]);
	expect(fading(openOpacities(beforePoint(html, point)))).toEqual([0.15]);
	expect(fading(openOpacities(beforeLine(html, point)))).toEqual([0.15]);
}

/** Escape closes the details, then the pin on `pinned`'s model. */
function expectLayeredEscape(
	html: () => string,
	points: readonly ValuePoint[],
	pinned: ValuePoint,
) {
	escape();
	expect(tagOpacities(html(), points)).toEqual([0.25, 0.25, 1]);
	expect(tag(pinned).getAttribute("aria-pressed")).toBe("true");
	escape();
	expect(tagOpacities(html(), points)).toEqual([1, 1, 1]);
	expect(tag(pinned).getAttribute("aria-pressed")).toBe("false");
}

describe("ValueChart, singling out", () => {
	const other = apiPoint(1, 30, 2);
	const third = apiPoint(2, 20, 3);
	const points = [point, other, third];

	it("fades a dimmed series as one group, so its hollow marker hides the line", () => {
		size.width = 960;
		const { html } = mountChart(points);
		fireEvent.mouseEnter(tag(other));
		expect(tagOpacities(html(), points)).toEqual([0.25, 1, 0.25]);
		expectOnlySecondLit(html(), points);
	});

	it("keeps a pinned point's model and a compared one lit, then peels Escape off in layers", () => {
		size.width = 960;
		const { html } = mountChart(points);
		fireEvent.click(tag(third));
		fireEvent.click(pointButton(point));
		fireEvent.mouseEnter(pointButton(other));
		expect(pointOpacities(html(), points)).toEqual([1, 1, 0.15]);
		expect(tagOpacities(html(), points)).toEqual([1, 1, 0.25]);
		expectLayeredEscape(html, points, third);
	});
});

describe("ValueChart, singling out", () => {
	const other = apiPoint(1, 30, 2);
	const third = apiPoint(2, 20, 3);
	const points = [point, other, third];

	it("drops a pin whose model leaves the chart", () => {
		size.width = 960;
		const chart = mountChart(points);
		fireEvent.click(tag(third));
		chart.replot([point, other]);
		chart.replot(points);
		expect(tagOpacities(chart.html(), points)).toEqual([1, 1, 1]);
	});
});
