// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { parseViewSearch } from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import { VIEW_PRESETS } from "./projection";
import { stubChartSize } from "./stubChartSize";
import { TradeoffChart } from "./TradeoffChart";

const size = { width: 960, height: 620 };

beforeEach(() => stubChartSize(size));
afterEach(cleanup);

/** The page's default plot on the intelligence benchmark, cut to timed options. */
const tradeoffs = viewPlot(parseViewSearch({})).charts.tradeoffs;
if (tradeoffs.kind === "empty") throw new Error(tradeoffs.reason);
const series = tradeoffs.drawn;
const families = [...new Set(series.map((s) => s.modelId))];

function mountChart() {
	render(
		<TradeoffChart
			series={series}
			angles={VIEW_PRESETS.perspective}
			onAnglesChange={vi.fn<() => void>()}
			view={BENCHMARK_VIEWS.intelligence}
		/>,
	);
}

function tag(family: FamilyId) {
	return screen.getByRole("button", {
		name: `Highlight ${familyName(family)}`,
	});
}

/** Every option's button; its parent group carries the option's opacity. */
function optionButtons() {
	return screen
		.getAllByRole("button")
		.filter((b) => b.tagName.toLowerCase() === "g")
		.filter((b) => !b.getAttribute("aria-label")?.startsWith("Highlight "));
}

function familyOf(button: Element) {
	return families.find((f) =>
		button.getAttribute("aria-label")?.startsWith(`${familyName(f)}, `),
	);
}

/** Each family's set of option opacities, as drawn. */
function familyOpacities() {
	const byFamily = new Map<FamilyId, Set<number>>();
	for (const button of optionButtons()) {
		const family = familyOf(button);
		if (!family) throw new Error("an option of no plotted model");
		const seen = byFamily.get(family) ?? new Set<number>();
		const opacity = Number(button.parentElement?.getAttribute("opacity"));
		byFamily.set(family, seen.add(opacity));
	}
	return byFamily;
}

/** The families none of whose options fade for focus. */
function litFamilies() {
	return new Set(
		[...familyOpacities()]
			.filter(([, opacities]) => !opacities.has(0.12))
			.map(([family]) => family),
	);
}

function optionOf(family: FamilyId) {
	const button = optionButtons().find((b) => familyOf(b) === family);
	if (!button) throw new Error(`no option of ${family}`);
	return button;
}

/** Hovers then clicks a model's tag, which pins it. */
function pinByTag(family: FamilyId) {
	fireEvent.mouseEnter(tag(family));
	expect(litFamilies()).toEqual(new Set([family]));
	fireEvent.click(tag(family));
	fireEvent.mouseLeave(tag(family));
	expect(litFamilies()).toEqual(new Set([family]));
	expect(tag(family).getAttribute("aria-pressed")).toBe("true");
}

/** A faded tag dims its leader but keeps its name readable. */
function expectFadedTag(family: FamilyId) {
	expect(tag(family).querySelector("line")?.getAttribute("opacity")).toBe(
		"0.25",
	);
	const name = tag(family).querySelector("text");
	expect(name).toBeTruthy();
	expect(
		name?.closest('[opacity]:not([opacity="1"]), [style*=opacity]'),
	).toBeNull();
}

/** Escape closes a pinned point's details, then the model pin on `pinned`. */
function expectLayeredEscape(pinned: FamilyId) {
	escape();
	expect(litFamilies()).toEqual(new Set([pinned]));
	escape();
	expect(litFamilies()).toEqual(new Set(families));
	expect(tag(pinned).getAttribute("aria-pressed")).toBe("false");
}

function escape() {
	return fireEvent.keyDown(window, { key: "Escape" });
}

describe("TradeoffChart, singling out", () => {
	it("fades other models while one is hovered or pinned, lights a pinned point's model, and peels Escape off in layers", () => {
		expect(families.length).toBeGreaterThan(2);
		const [pinned, other] = families;
		mountChart();
		expect(litFamilies()).toEqual(new Set(families));

		pinByTag(pinned);
		expectFadedTag(other);

		fireEvent.click(optionOf(other));
		expect(litFamilies()).toEqual(new Set([other]));
		expect(optionOf(other).parentElement?.getAttribute("opacity")).toBe("1");

		expectLayeredEscape(pinned);
	});
});

function beaten(button: Element) {
	return button
		.getAttribute("aria-label")
		?.endsWith("beaten by another option");
}

/** Pinning then leaving a beaten option drops its line; another draws its own. */
function expectPreviewOnly(first: Element, next: Element) {
	fireEvent.mouseEnter(first);
	expect(dropsLine(first)).toBe(true);
	fireEvent.click(first);
	fireEvent.mouseLeave(first);
	expect(dropsLine(first)).toBe(false);
	fireEvent.mouseEnter(next);
	expect(dropsLine(next)).toBe(true);
	expect(dropsLine(first)).toBe(false);
}

/** Whether an option draws a line down to the floor beside its button. */
function dropsLine(button: Element) {
	return Boolean(button.parentElement?.querySelector(":scope > line"));
}

describe("TradeoffChart, drop lines", () => {
	it("drops a line from each option worth weighing, and from a beaten one only during preview", () => {
		mountChart();
		const worth = optionButtons().filter((b) => !beaten(b));
		const [hovered, ...rest] = optionButtons().filter(beaten);
		if (!hovered) throw new Error("the default plot has a beaten option");
		expect(worth.length).toBeGreaterThan(0);
		expect(worth.every(dropsLine)).toBe(true);
		expect([hovered, ...rest].some(dropsLine)).toBe(false);
		expectPreviewOnly(hovered, rest[0]);
	});
});

/** Each model tag's leader line. */
function leaders() {
	return families.map((family) => {
		const leader = tag(family).querySelector("line");
		if (!leader) throw new Error(`no leader for ${family}`);
		return leader;
	});
}

/** The axes' tick labels and titles: the chart's text outside its tags. */
function axisLabels() {
	const chart = tag(families[0]).closest('[aria-roledescription="3D chart"]');
	return [...(chart?.querySelectorAll("text") ?? [])].filter(
		(text) => !text.closest("[role=button]"),
	);
}

function paintsAfter(later: Node, earlier: Node) {
	return Boolean(
		earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
	);
}

describe("TradeoffChart, axis labels", () => {
	it("draws every axis label over the model tags' leaders", () => {
		render(
			<TradeoffChart
				series={series}
				angles={VIEW_PRESETS.top}
				onAnglesChange={vi.fn<() => void>()}
				view={BENCHMARK_VIEWS.intelligence}
			/>,
		);
		const labels = axisLabels();
		const words = labels.map((l) => l.textContent ?? "");
		expect(words).toContain("Time per task (min)");
		expect(words.filter((word) => /^\d+$/.test(word))).not.toEqual([]);
		for (const label of labels) {
			expect(leaders().every((leader) => paintsAfter(label, leader))).toBe(
				true,
			);
		}
	});
});
