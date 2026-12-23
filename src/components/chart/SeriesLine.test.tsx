// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { scaleLinear } from "d3-scale";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { buildSeries } from "#/lib/series";
import { useChartFocus } from "./chartFocus";
import { SeriesLine } from "./ChartParts";
import { markerPath } from "./geometry";
import { pointOpacities, lineOpacities } from "./markupOpacity";
import { point, benchmark, seriesThrough } from "./valueFixtures";

afterEach(cleanup);

const x = scaleLinear().domain([0, 2]).range([0, 200]);
const y = scaleLinear().domain([0, 80]).range([400, 0]);

/** One series with its focus, as the chart draws it. */
function Line({ series }: { series: ReturnType<typeof buildSeries>[number] }) {
	const focus = useChartFocus({ current: null }, series.points);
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

type Footing = "api" | "plan" | "estimated";

/** `point`'s series drawn as a `footing` one. */
function seriesAs(footing: Footing) {
	const [built] = seriesThrough([point]);
	const marker = footing === "api" ? built.pricing.marker : "diamond";
	return { ...built, pricing: { ...built.pricing, footing, marker } };
}

/** The shown point keeps its footing's fill, and API lines their dashes. */
function expectFootingMarker(
	view: ReturnType<typeof render>,
	series: ReturnType<typeof seriesAs>,
	footing: Footing,
) {
	const html = view.container.innerHTML;
	const button = view.getByRole("button");
	expect(html).toContain(
		`d="${markerPath(series.pricing.marker, x(1), y(40), 6)}"`,
	);
	expect(button.querySelector("path[stroke]")?.getAttribute("fill")).toBe(
		{ api: "var(--bg)", plan: series.color, estimated: "none" }[footing],
	);
	expectHalfFill(button, footing === "estimated" ? series.color : null);
	expect(html.includes('stroke-dasharray="3 4"')).toBe(footing === "api");
}

/** An estimated marker's half fill of `color`; none for the other footings. */
function expectHalfFill(button: Element, color: string | null) {
	const half = button.querySelector("path[clip-path]");
	expect(half?.getAttribute("fill") ?? null).toBe(color);
	expect(button.querySelector("rect")?.getAttribute("width") ?? null).toBe(
		color && "0.5",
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
			const series = seriesAs(footing);
			const view = render(<Line series={series} />);
			fireEvent.mouseEnter(view.getByRole("button"));
			expect(view.getByRole("button").getAttribute("tabindex")).toBe("0");
			expectFootingMarker(view, series, footing);
		},
	);
});
