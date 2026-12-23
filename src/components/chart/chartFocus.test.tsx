// @vitest-environment happy-dom
import {
	act,
	cleanup,
	fireEvent,
	render,
	type RenderResult,
	renderHook,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { type ChartFocus, useChartFocus } from "./chartFocus";
import {
	all,
	atGpt,
	atHaiku,
	enter,
	gpt,
	haiku,
	keyboard,
	litTags,
	mount,
	noChart,
	opus,
	pinnedModels,
	point,
	points,
} from "./focusFixtures";

afterEach(cleanup);

/** The focus hook under a Pin button, with a Haiku label it can unmount. */
function Labels({ shown }: { shown: boolean }) {
	const focus = useChartFocus(noChart, points);
	return (
		<>
			<button type="button" onClick={() => focus.toggleModel(opus)}>
				Pin Opus
			</button>
			<output>{litTags(focus, all).join(" ")}</output>
			<svg>{shown && <HaikuTag focus={focus} />}</svg>
		</>
	);
}

function HaikuTag({ focus }: { focus: ChartFocus }) {
	return (
		<g data-testid="tag" {...focus.modelTarget(haiku)}>
			<text>Haiku</text>
		</g>
	);
}

/** Pins Opus, then hovers and focuses the Haiku label. */
function previewTag(view: RenderResult) {
	fireEvent.click(view.getByText("Pin Opus"));
	fireEvent.mouseEnter(view.getByTestId("tag"));
	fireEvent.focus(view.getByTestId("tag"));
}

function escape() {
	return fireEvent.keyDown(window, { key: "Escape" });
}

/** A chart with a pinned and a previewed model, and pinned and hovered points. */
function mountSingledOut() {
	const chart = mount(points);
	chart.act((f) => f.toggleModel(opus));
	chart.act((f) => f.modelTarget(haiku).onMouseEnter());
	chart.act((f) => f.pointTarget(atGpt).onClick());
	chart.act((f) => f.pointTarget(atHaiku).onMouseEnter());
	return chart;
}

/** Escape closes the open details, and a second one the pin on Opus. */
function expectDetailsThenPins(chart: ReturnType<typeof mount>) {
	escape();
	expect(chart.focus().details).toBeNull();
	expect(pinnedModels(chart.focus(), all)).toEqual([opus]);
	escape();
	expect(pinnedModels(chart.focus(), all)).toEqual([]);
}

/** A chart's element inside a sheet that made it inert. */
function inertChart() {
	const sheet = document.createElement("div");
	sheet.setAttribute("inert", "");
	const element = document.createElement("div");
	sheet.append(element);
	return element;
}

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
});

describe("useChartFocus, model labels", () => {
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
		const view = render(<Labels shown />);
		function lit() {
			return view.container.querySelector("output")?.textContent;
		}
		previewTag(view);
		expect(lit()).toBe(`${opus} ${haiku}`);
		view.rerender(<Labels shown />);
		expect(lit()).toBe(`${opus} ${haiku}`);
		view.rerender(<Labels shown={false} />);
		view.rerender(<Labels shown />);
		expect(lit()).toBe(opus);
	});
});

describe("useChartFocus, Escape", () => {
	it("closes the details first, then the model pins and their previews", () => {
		const chart = mountSingledOut();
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
		expectDetailsThenPins(chart);
	});

	it("leaves Escape alone while a sheet makes the chart inert", () => {
		const element = inertChart();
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
