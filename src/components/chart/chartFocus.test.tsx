// @vitest-environment happy-dom
import {
	act,
	cleanup,
	fireEvent,
	render,
	renderHook,
} from "@testing-library/react";
import type { FocusEvent, KeyboardEvent } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import type { PlottableBenchmark, ValuePoint } from "#/domain/value";
import { buildSeries } from "#/lib/series";
import { type ChartFocus, useChartFocus } from "./chartFocus";
import type { RestingEmphasis } from "./chartFocus";

afterEach(cleanup);

const opus = "claude-opus-5-5" as FamilyId;
const haiku = "claude-haiku-5-5" as FamilyId;
const gpt = "gpt-5" as FamilyId;

/** A fresh point object each call, as every chart rebuild makes. */
function point(family: FamilyId, effort = "low"): ValuePoint {
	return {
		lineKey: `${family}@api`,
		benchmark: { id: `${family}-${effort}`, family } as PlottableBenchmark,
		score: 40,
		costPerTaskUsd: 1,
		pricing: { kind: "api" },
	};
}

const chart = { current: null };

function mount(points: readonly ValuePoint[], resting?: RestingEmphasis) {
	const hook = renderHook(
		({ points }) => useChartFocus(chart, points, resting),
		{ initialProps: { points } },
	);
	const focus = () => hook.result.current;
	/** Runs `step` on the latest focus, as a click or key would. */
	const act$ = (step: (focus: ChartFocus) => void) => act(() => step(focus()));
	return {
		focus,
		act: act$,
		replot: (next: readonly ValuePoint[]) => hook.rerender({ points: next }),
	};
}

const keyboard = {
	currentTarget: { matches: () => true },
} as unknown as FocusEvent;
const enter = { key: "Enter", preventDefault: () => {} } as KeyboardEvent;

/** Which of `families` have a solid tag. */
const litTags = (focus: ChartFocus, families: readonly FamilyId[]) =>
	families.filter((id) => focus.model(id).tagOpacity === 1);

const pinnedModels = (focus: ChartFocus, families: readonly FamilyId[]) =>
	families.filter((id) => focus.model(id).pinned);

const all = [opus, haiku, gpt];
const points = all.map((family) => point(family));
const [atOpus, atHaiku, atGpt] = points;

describe("useChartFocus, model labels", () => {
	it("previews a model only while hovered", () => {
		const chart = mount(points);
		expect(litTags(chart.focus(), all)).toEqual(all);
		chart.act((f) => f.modelTarget(opus).onMouseEnter());
		expect(litTags(chart.focus(), all)).toEqual([opus]);
		chart.act((f) => f.modelTarget(opus).onMouseLeave());
		expect(litTags(chart.focus(), all)).toEqual(all);
	});

	it("ignores a stale leave and returns to the focused model after a hover", () => {
		const chart = mount(points);
		chart.act((f) => f.modelTarget(opus).onFocus(keyboard));
		chart.act((f) => f.modelTarget(haiku).onMouseEnter());
		chart.act((f) => f.modelTarget(gpt).onMouseLeave());
		expect(litTags(chart.focus(), all)).toEqual([haiku]);
		chart.act((f) => f.modelTarget(haiku).onMouseLeave());
		expect(litTags(chart.focus(), all)).toEqual([opus]);
	});

	it("keeps clicked models lit beside each other, and a hovered one beside them", () => {
		const chart = mount(points);
		chart.act((f) => f.modelTarget(opus).onClick());
		chart.act((f) => f.modelTarget(opus).onMouseLeave());
		chart.act((f) => f.modelTarget(haiku).onKeyDown(enter));
		expect(pinnedModels(chart.focus(), all)).toEqual([opus, haiku]);
		chart.act((f) => f.modelTarget(gpt).onMouseEnter());
		expect(litTags(chart.focus(), all)).toEqual(all);
		expect(pinnedModels(chart.focus(), all)).toEqual([opus, haiku]);
	});

	it("unpins a hovered model at once, keeping the other pins", () => {
		const chart = mount(points);
		chart.act((f) => f.toggleModel(opus));
		chart.act((f) => f.modelTarget(haiku).onMouseEnter());
		chart.act((f) => f.modelTarget(haiku).onClick());
		chart.act((f) => f.modelTarget(haiku).onClick());
		expect(litTags(chart.focus(), all)).toEqual([opus]);
		expect(chart.focus().model(gpt)).toEqual({
			pinned: false,
			faded: true,
			tagOpacity: 0.25,
			legendOpacity: 0.4,
		});
	});

	it("forgets a pin whose model is deselected, so a reselect starts clean", () => {
		const chart = mount(points);
		chart.act((f) => f.toggleModel(opus));
		chart.act((f) => f.modelTarget(opus).onMouseEnter());
		chart.replot([atHaiku, atGpt]);
		chart.replot(all.map((family) => point(family)));
		expect(pinnedModels(chart.focus(), all)).toEqual([]);
		expect(litTags(chart.focus(), all)).toEqual(all);
	});

	it("ends a label's previews when it unmounts, so they never return over the pin", () => {
		function Labels({ shown }: { shown: boolean }) {
			const focus = useChartFocus(chart, points);
			return (
				<>
					<button type="button" onClick={() => focus.toggleModel(opus)}>
						Pin Opus
					</button>
					<output>{litTags(focus, all).join(" ")}</output>
					<svg>
						{shown && (
							<g data-testid="tag" {...focus.modelTarget(haiku)}>
								<text>Haiku</text>
							</g>
						)}
					</svg>
				</>
			);
		}
		const view = render(<Labels shown />);
		const lit = () => view.container.querySelector("output")?.textContent;
		fireEvent.click(view.getByText("Pin Opus"));
		fireEvent.mouseEnter(view.getByTestId("tag"));
		fireEvent.focus(view.getByTestId("tag"));
		expect(lit()).toBe(`${opus} ${haiku}`);
		view.rerender(<Labels shown />);
		expect(lit()).toBe(`${opus} ${haiku}`);
		view.rerender(<Labels shown={false} />);
		view.rerender(<Labels shown />);
		expect(lit()).toBe(opus);
	});
});

describe("useChartFocus, points", () => {
	// Each point is its model's only line.
	const series = buildSeries(
		points.map((p) => ({
			key: p.lineKey,
			family: p.benchmark.family,
			pricing: p.pricing,
			points: [p],
		})),
	);
	const seriesOpacities = (focus: ChartFocus) =>
		series.map((s) => focus.series(s).opacity);

	it("keeps keyboard focus visible on both charts during a hold", () => {
		const chart = mount(points);
		chart.act((f) => f.pointTarget(atOpus).onKeyDown(enter));
		chart.act((f) =>
			f
				.pointTarget(atHaiku)
				.onKeyDown({ ...enter, shiftKey: true } as KeyboardEvent),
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

	it("ignores a mouse press's focus, and closes a pin clicked again", () => {
		const chart = mount(points);
		const mouse = {
			currentTarget: { matches: () => false },
		} as unknown as FocusEvent;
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

describe("useChartFocus, a held comparison", () => {
	const shift = { shiftKey: true };
	const shiftEnter = {
		key: "Enter",
		shiftKey: true,
		preventDefault: () => {},
	} as KeyboardEvent;
	const compared = (point: ValuePoint) => ({
		point,
		pinned: true,
		selected: atOpus,
	});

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

describe("useChartFocus, Escape", () => {
	const escape = () => fireEvent.keyDown(window, { key: "Escape" });

	it("closes the details first, then the model pins and their previews", () => {
		const chart = mount(points);
		chart.act((f) => f.toggleModel(opus));
		chart.act((f) => f.modelTarget(haiku).onMouseEnter());
		chart.act((f) => f.pointTarget(atGpt).onClick());
		chart.act((f) => f.pointTarget(atHaiku).onMouseEnter());
		escape();
		expect(chart.focus().details).toBeNull();
		expect(litTags(chart.focus(), all)).toEqual([opus, haiku]);
		escape();
		expect(pinnedModels(chart.focus(), all)).toEqual([]);
		expect(litTags(chart.focus(), all)).toEqual(all);
	});

	it("leaves open details and model pins alone for any other key", () => {
		const chart = mount(points);
		chart.act((f) => f.toggleModel(opus));
		chart.act((f) => f.pointTarget(atGpt).onClick());
		fireEvent.keyDown(window, { key: "a" });
		expect(chart.focus().details?.point).toBe(atGpt);
		expect(pinnedModels(chart.focus(), all)).toEqual([opus]);
		escape();
		expect(chart.focus().details).toBeNull();
		expect(pinnedModels(chart.focus(), all)).toEqual([opus]);
		escape();
		expect(pinnedModels(chart.focus(), all)).toEqual([]);
	});

	it("leaves Escape alone while a sheet makes the chart inert", () => {
		const sheet = document.createElement("div");
		sheet.setAttribute("inert", "");
		const element = document.createElement("div");
		sheet.append(element);
		const hook = renderHook(() => useChartFocus({ current: element }, points));
		act(() => hook.result.current.toggleModel(opus));
		escape();
		expect(pinnedModels(hook.result.current, all)).toEqual([opus]);
	});

	it("leaves Escape typed in a text field alone", () => {
		const chart = mount(points);
		chart.act((f) => f.toggleModel(opus));
		const field = document.createElement("input");
		document.body.append(field);
		fireEvent.keyDown(field, { key: "Escape" });
		expect(pinnedModels(chart.focus(), all)).toEqual([opus]);
		field.remove();
	});
});
