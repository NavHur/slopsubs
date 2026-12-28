// @vitest-environment happy-dom
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { ValuePoint } from "#/domain/value";
import { buildSeries } from "#/lib/series";
import type { ChartFocus } from "./chartFocus";
import {
	all,
	atGpt,
	atHaiku,
	atOpus,
	enter,
	gpt,
	haiku,
	keyboard,
	litTags,
	mount,
	opus,
	point,
	points,
} from "./focusFixtures";

afterEach(cleanup);

// Each point is its model's only line.
const series = buildSeries(
	points.map((p) => ({
		key: p.lineKey,
		family: p.benchmark.family,
		pricing: p.pricing,
		points: [p],
	})),
);
function seriesOpacities(focus: ChartFocus) {
	return series.map((s) => focus.series(s).opacity);
}

describe("useChartFocus, points", () => {
	it("keeps keyboard focus visible on both charts during a hold", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onKeyDown(enter));
		chart.act((f) =>
			f.pointTarget(atHaiku).onKeyDown({ ...enter, shiftKey: true }),
		);
		chart.act((f) => f.pointTarget(atGpt).onFocus(keyboard));
		expect(chart.focus().details).toEqual({
			point: atHaiku,
			selected: atOpus,
			pinned: true,
		});
		expect(seriesOpacities(chart.focus())).toEqual([1, 1, 1]);
		expect(chart.focus().option(atGpt, false)).toBe(1);
	});

	it("previews a hovered point's details and lights only its series", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onMouseEnter());
		expect(chart.focus().details).toEqual({
			point: atOpus,
			pinned: false,
			selected: null,
		});
		expect(chart.focus().isShown(atOpus)).toBe(true);
		expect(seriesOpacities(chart.focus())).toEqual([1, 0.15, 0.15]);
	});

	it("keeps both compared models lit while another point is weighed against the pin", () => {
		const chart = mount(points);
		chart.act((f) => f.toggleModel(gpt));
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atHaiku).onMouseEnter());
		expect(chart.focus().details?.selected).toBe(atOpus);
		expect(litTags(chart.focus(), all)).toEqual([opus, haiku]);
		expect(seriesOpacities(chart.focus())).toEqual([1, 1, 0.15]);
		chart.act((f) => f.pointTarget(atHaiku).onMouseLeave());
		expect(chart.focus().details).toEqual({
			point: atOpus,
			pinned: true,
			selected: null,
		});
	});
});

describe("useChartFocus, points", () => {
	it("keeps hover and keyboard focus apart", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onFocus(keyboard));
		chart.act((f) => f.pointTarget(atHaiku).onMouseEnter());
		expect(chart.focus().details?.point).toBe(atHaiku);
		chart.act((f) => f.pointTarget(atHaiku).onMouseLeave());
		expect(chart.focus().details?.point).toBe(atOpus);
		chart.act((f) => f.pointTarget(atOpus).onBlur());
		expect(chart.focus().details).toBeNull();
	});

	it("compares nothing while the pinned point itself is hovered", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atOpus).onMouseEnter());
		expect(chart.focus().details).toEqual({
			point: atOpus,
			pinned: true,
			selected: null,
		});
	});

	it("keeps the hovered point when focus leaves another, and ignores a stale leave", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atHaiku).onMouseEnter());
		chart.act((f) => f.pointTarget(atOpus).onFocus(keyboard));
		chart.act((f) => f.pointTarget(atOpus).onBlur());
		expect(chart.focus().details?.point).toBe(atHaiku);
		chart.act((f) => f.pointTarget(atGpt).onMouseEnter());
		chart.act((f) => f.pointTarget(atHaiku).onMouseLeave());
		expect(chart.focus().details?.point).toBe(atGpt);
	});

	it("moves a preview onto the rebuilt point", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onMouseEnter());
		const rebuilt = all.map((family) => point(family));
		chart.replot(rebuilt);
		expect(chart.focus().details?.point).toBe(rebuilt[0]);
		expect(chart.focus().isShown(rebuilt[0])).toBe(true);
	});
});

describe("useChartFocus, points", () => {
	it("ignores a mouse press's focus, and closes a pin clicked again", () => {
		const chart = mount(points);
		const mouse = { currentTarget: { matches: () => false } };
		chart.act((f) => f.pointTarget(atOpus).onFocus(mouse));
		expect(chart.focus().details).toBeNull();
		chart.act((f) => f.pointTarget(atOpus).onMouseEnter());
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atOpus).onClick());
		expect(chart.focus().details).toBeNull();
	});

	it("holds a pin across a rebuild of every point, and drops one that leaves", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		const rebuilt = all.map((family) => point(family));
		chart.replot(rebuilt);
		expect(chart.focus().details?.point).toBe(rebuilt[0]);
		chart.replot([atHaiku]);
		chart.replot(points);
		expect(chart.focus().details).toBeNull();
	});

	it("forgets a point's pin, hover and focus together when it leaves the chart", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atOpus).onMouseEnter());
		chart.act((f) => f.pointTarget(atOpus).onFocus(keyboard));
		expect(chart.focus().details?.point).toBe(atOpus);
		chart.replot([atHaiku, atGpt]);
		expect(chart.focus().details).toBeNull();
		chart.replot(points);
		expect(chart.focus().details).toBeNull();
	});

	it("keeps only a resting frontier's points lit while nothing is singled out", () => {
		const resting = { lit: new Set([atOpus]), models: [opus] };
		const chart = mount(points, resting);
		const opusLine = chart.focus().series(series[0]);
		expect(opusLine.opacity).toBe(1);
		expect(opusLine.lineOpacity).toBe(0.15);
		expect(opusLine.pointOpacity(atOpus)).toBe(1);
		expect(chart.focus().series(series[1]).pointOpacity(atHaiku)).toBe(0.15);
		expect(litTags(chart.focus(), all)).toEqual([opus]);
		chart.act((f) => f.modelTarget(haiku).onMouseEnter());
		expect(seriesOpacities(chart.focus())).toEqual([0.15, 1, 0.15]);
	});
});

describe("useChartFocus, points", () => {
	it("previews the point the keyboard reaches while the mouse rests on another", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atHaiku).onMouseEnter());
		chart.act((f) => f.pointTarget(atOpus).onFocus(keyboard));
		expect(chart.focus().details?.point).toBe(atOpus);
		chart.act((f) => f.modelTarget(gpt).onMouseEnter());
		chart.act((f) => f.modelTarget(haiku).onFocus(keyboard));
		chart.act((f) => f.pointTarget(atOpus).onBlur());
		chart.act((f) => f.pointTarget(atHaiku).onMouseLeave());
		expect(litTags(chart.focus(), all)).toEqual([haiku]);
	});

	it("fades 3D options further than beaten ones, and keeps a shown one solid", () => {
		const chart = mount(points);
		expect(chart.focus().option(atGpt, false)).toBe(0.25);
		chart.act((f) => f.pointTarget(atOpus).onMouseEnter());
		expect(chart.focus().option(atOpus, false)).toBe(1);
		expect(chart.focus().option(atGpt, true)).toBe(0.12);
		expect(chart.focus().effortLine(opus, true)).toBe(1);
		expect(chart.focus().effortLine(gpt, true)).toBe(0.12);
	});
});

const shift = { shiftKey: true };
const shiftEnter = { ...enter, shiftKey: true };

function compared(held: ValuePoint) {
	return { point: held, pinned: true, selected: atOpus };
}

describe("useChartFocus, a held comparison", () => {
	it("cancels Compare with on a second press", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.toggleCompareNext());
		chart.act((f) => f.toggleCompareNext());
		expect(chart.focus().comparingNext).toBe(false);
		chart.act((f) => f.pointTarget(atHaiku).onClick());
		expect(chart.focus().details).toEqual({
			point: atHaiku,
			pinned: true,
			selected: null,
		});
	});

	it("holds with Shift+Enter, and swaps the held point for another", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onKeyDown(enter));
		chart.act((f) => f.pointTarget(atHaiku).onKeyDown(shiftEnter));
		chart.act((f) => f.pointTarget(atGpt).onKeyDown(shiftEnter));
		expect(chart.focus().details).toEqual(compared(atGpt));
	});

	it("lets the held point go when it is Shift-clicked again", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atHaiku).onClick(shift));
		chart.act((f) => f.pointTarget(atHaiku).onClick(shift));
		expect(chart.focus().details).toEqual({
			point: atOpus,
			pinned: true,
			selected: null,
		});
	});

	it("pins a Shift-clicked point when nothing is pinned to hold it against", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atHaiku).onClick(shift));
		expect(chart.focus().details?.point).toBe(atHaiku);
		expect(chart.focus().details?.selected).toBeNull();
	});
});

describe("useChartFocus, a held comparison", () => {
	it("drops the held point when the pin closes or moves", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atHaiku).onClick(shift));
		chart.act((f) => f.pointTarget(atGpt).onClick());
		expect(chart.focus().details?.selected).toBeNull();
		chart.act((f) => f.pointTarget(atHaiku).onClick(shift));
		chart.act((f) => f.closeDetails());
		expect(chart.focus().details).toBeNull();
		chart.act((f) => f.pointTarget(atOpus).onClick());
		expect(chart.focus().details?.selected).toBeNull();
	});

	it("holds the next point pressed after Compare with, for touch", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.toggleCompareNext());
		expect(chart.focus().comparingNext).toBe(true);
		chart.act((f) => f.pointTarget(atHaiku).onClick());
		expect(chart.focus().details).toEqual(compared(atHaiku));
		expect(chart.focus().comparingNext).toBe(false);
	});

	it("forgets a held point that leaves the chart, and keeps the pin", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onClick());
		chart.act((f) => f.pointTarget(atHaiku).onClick(shift));
		chart.replot([atOpus, atGpt]);
		expect(chart.focus().details).toEqual({
			point: atOpus,
			pinned: true,
			selected: null,
		});
		chart.replot(points);
		expect(chart.focus().details?.selected).toBeNull();
	});
});
