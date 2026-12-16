// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { pagePlot } from "#/lib/pagePlot";
import { parseViewSearch } from "#/lib/view";
import { VIEW_PRESETS } from "./projection";
import { TradeoffChart } from "./TradeoffChart";

vi.mock("./useChartRef", () => ({
	useChartRef: () => ({
		ref: () => {},
		element: { current: null },
		size: { width: 960, height: 620 },
	}),
}));

afterEach(cleanup);

/** The page's default plot on the intelligence tab, cut to timed options. */
const tradeoffs = pagePlot(parseViewSearch({})).charts.tradeoffs;
if (tradeoffs.kind === "empty") throw new Error(tradeoffs.reason);
const series = tradeoffs.drawn;
const families = [...new Set(series.map((s) => s.modelId))];

function mountChart() {
	render(
		<TradeoffChart
			series={series}
			angles={VIEW_PRESETS.perspective}
			onAnglesChange={() => {}}
			view={BENCHMARK_VIEWS.intelligence}
		/>,
	);
}

const tag = (family: FamilyId) =>
	screen.getByRole("button", { name: `Highlight ${familyName(family)}` });

/** Every option's button; its parent group carries the option's opacity. */
const optionButtons = () =>
	screen
		.getAllByRole("button")
		.filter((b) => b.tagName.toLowerCase() === "g")
		.filter((b) => !b.hasAttribute("aria-pressed"));

const familyOf = (button: Element) =>
	families.find((f) =>
		button.getAttribute("aria-label")?.startsWith(`${familyName(f)}, `),
	);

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
const litFamilies = () =>
	new Set(
		[...familyOpacities()]
			.filter(([, opacities]) => !opacities.has(0.12))
			.map(([family]) => family),
	);

const escape = () => fireEvent.keyDown(window, { key: "Escape" });

describe("TradeoffChart, singling out", () => {
	it("fades other models while one is hovered or pinned, lights a pinned point's model, and peels Escape off in layers", () => {
		expect(families.length).toBeGreaterThan(2);
		const [pinned, other] = families;
		mountChart();
		const otherOption = () => {
			const button = optionButtons().find((b) => familyOf(b) === other);
			if (!button) throw new Error("no option of the second model");
			return button;
		};
		expect(litFamilies()).toEqual(new Set(families));

		fireEvent.mouseEnter(tag(pinned));
		expect(litFamilies()).toEqual(new Set([pinned]));
		fireEvent.click(tag(pinned));
		fireEvent.mouseLeave(tag(pinned));
		expect(litFamilies()).toEqual(new Set([pinned]));
		expect(tag(pinned).getAttribute("aria-pressed")).toBe("true");
		// A faded tag dims its logo and leader but keeps its name readable.
		expect(tag(other).querySelector("g")?.getAttribute("opacity")).toBe("0.25");
		const name = tag(other).querySelector("text");
		expect(name).toBeTruthy();
		expect(
			name?.closest('[opacity]:not([opacity="1"]), [style*=opacity]'),
		).toBeNull();

		fireEvent.click(otherOption());
		expect(litFamilies()).toEqual(new Set([other]));
		expect(otherOption().parentElement?.getAttribute("opacity")).toBe("1");

		escape();
		expect(litFamilies()).toEqual(new Set([pinned]));
		escape();
		expect(litFamilies()).toEqual(new Set(families));
		expect(tag(pinned).getAttribute("aria-pressed")).toBe("false");
	});
});

/** Whether an option draws a line down to the floor beside its button. */
const dropsLine = (button: Element) =>
	Boolean(button.parentElement?.querySelector(":scope > line"));

describe("TradeoffChart, drop lines", () => {
	it("drops a line from each option worth weighing, and from a beaten one only during preview", () => {
		mountChart();
		const beaten = (b: Element) =>
			b.getAttribute("aria-label")?.endsWith("beaten by another option");
		const worth = optionButtons().filter((b) => !beaten(b));
		const [hovered, ...rest] = optionButtons().filter(beaten);
		if (!hovered) throw new Error("the default plot has a beaten option");
		expect(worth.length).toBeGreaterThan(0);
		expect(worth.every(dropsLine)).toBe(true);
		expect([hovered, ...rest].some(dropsLine)).toBe(false);
		fireEvent.mouseEnter(hovered);
		expect(dropsLine(hovered)).toBe(true);
		fireEvent.click(hovered);
		fireEvent.mouseLeave(hovered);
		expect(dropsLine(hovered)).toBe(false);
		fireEvent.mouseEnter(rest[0]);
		expect(dropsLine(rest[0])).toBe(true);
		expect(dropsLine(hovered)).toBe(false);
	});
});

/** Each model tag's leader line. */
const leaders = () =>
	families.map((family) => {
		const leader = tag(family).querySelector("line");
		if (!leader) throw new Error(`no leader for ${family}`);
		return leader;
	});

/** The axes' tick labels and titles: the chart's text outside its tags. */
const axisLabels = () => {
	const chart = tag(families[0]).closest('[aria-roledescription="3D chart"]');
	return [...(chart?.querySelectorAll("text") ?? [])].filter(
		(text) => !text.closest("[role=button]"),
	);
};

const paintsAfter = (later: Node, earlier: Node) =>
	Boolean(
		earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
	);

/** The page-coloured outline a label is drawn with, as its stroke width. */
const haloWidth = (label: Element) => {
	const halo = label.closest("[paint-order=stroke]");
	return halo?.getAttribute("class")?.includes("stroke-bg")
		? Number(halo.getAttribute("stroke-width"))
		: 0;
};

describe("TradeoffChart, axis labels", () => {
	it("draws every axis label over the model tags' leaders, outlined in the page colour, so a leader breaks round a label it passes", () => {
		render(
			<TradeoffChart
				series={series}
				angles={VIEW_PRESETS.top}
				onAnglesChange={() => {}}
				view={BENCHMARK_VIEWS.intelligence}
			/>,
		);
		const labels = axisLabels();
		expect(labels.map((l) => l.textContent)).toEqual(
			expect.arrayContaining(["50", "Time per task (min)"]),
		);
		for (const label of labels) {
			expect(leaders().every((leader) => paintsAfter(label, leader))).toBe(
				true,
			);
			expect(haloWidth(label)).toBeGreaterThan(0);
		}
	});
});
