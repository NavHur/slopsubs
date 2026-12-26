// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { ValuePoint } from "#/domain/value";
import { familyName } from "#/lib/families";
import { pointOpacities, lineOpacities, tagOpacities } from "./markupOpacity";
import { stubChartSize } from "./stubChartSize";
import { ValueChart } from "./ValueChart";
import {
	point,
	benchmark,
	drawnThrough,
	apiPoint,
	onPlan,
} from "./valueFixtures";

const size = { width: 960, height: 620 };
beforeEach(() => stubChartSize(size));
afterEach(cleanup);

/** The markup of the chart once laid out at the current size. */
function chart(points: ValuePoint[], labels = true, pareto = false) {
	const view = render(
		<ValueChart
			series={drawnThrough(points)}
			scale="log"
			showPareto={pareto}
			showLabels={labels}
			benchmark={benchmark}
		/>,
	);
	const html = view.container.innerHTML;
	view.unmount();
	return html;
}

/** A dearer, lower-scoring effort of `point`'s model, off the frontier. */
const pricierPoint: ValuePoint = {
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

/** Only `point`, the frontier's, stays lit beside its model's and another. */
function expectFrontierOnly(
	html: string,
	points: readonly ValuePoint[],
	dominated: ValuePoint,
) {
	expect(pointOpacities(html, points)).toEqual([1, 0.15, 0.15]);
	expect(lineOpacities(html, [point, dominated])).toEqual([0.15, 0.15]);
	expect(tagOpacities(html, [point, dominated])).toEqual([1, 0.25]);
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
	it("says in a plan point's name that its cap is an estimate", () => {
		expect(chart([onPlan(point)])).toMatch(
			/aria-label="[^"]*effective cost per task[^"]*, estimated cap/,
		);
		expect(chart([point])).not.toContain("estimated cap");
	});
});

describe("ValueChart", () => {
	it("fades all but the frontier's points, and tags off it, while the Pareto line shows", () => {
		size.width = 960;
		const dominated = apiPoint(1, 30, 2);
		const points = [point, pricierPoint, dominated];
		const off = chart(points, true, false);
		expect(pointOpacities(off, points)).toEqual([1, 1, 1]);
		expect(lineOpacities(off, [point, dominated])).toEqual([1, 1]);
		expect(tagOpacities(off, [point, dominated])).toEqual([1, 1]);
		expectFrontierOnly(chart(points, true, true), points, dominated);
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
