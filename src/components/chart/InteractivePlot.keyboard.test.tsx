// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { plans } from "#/data";
import { linePoints, type ValuePoint } from "#/domain/value";
import { COVERED_FAMILIES, familyName } from "#/lib/families";
import { parseViewSearch } from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import {
	view,
	apiPoint,
	valueChart,
	timedSeries,
	pointButton,
	optionButton,
	watchScrolls,
} from "./interactiveFixtures";
import { VIEW_PRESETS } from "./projection";
import { stubChartSize } from "./stubChartSize";
import { TradeoffChart } from "./TradeoffChart";

const size = { width: 960, height: 620 };
beforeEach(() => stubChartSize(size));
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

/** An API point of the first family's two efforts, and of another family. */
const cheap = apiPoint(0, 40, 1);
const pricier = apiPoint(0, 50, 3, "-pricier");
const other = apiPoint(1, 30, 2);

function planPoint() {
	const chart = viewPlot(
		parseViewSearch({
			plans: plans.map((p) => p.id),
			families: COVERED_FAMILIES,
		}),
	).charts["cost-vs-score"];
	if (chart.kind === "empty") throw new Error(chart.reason);
	const plan = linePoints(chart.drawn).find((p) => p.pricing.kind === "plan");
	if (!plan) throw new Error("fixture needs a plan point");
	return plan;
}

/** A plan point, and two API points on its model's line. */
function mixedLine() {
	const plan = planPoint();
	const api = {
		...cheap,
		benchmark: { ...cheap.benchmark, family: plan.benchmark.family },
		lineKey: `${plan.benchmark.family}@api`,
	};
	const next = {
		...api,
		benchmark: { ...api.benchmark, id: "next", effortLabel: "next" },
	};
	return { plan, api, next };
}

/** A keyboard, with charts laid out at a desktop width. */
function setupWide() {
	size.width = 960;
	return userEvent.setup();
}

/** The value chart at a desktop width, with a keyboard to drive it. */
function setup(points: readonly ValuePoint[] = [cheap, pricier, other]) {
	size.width = 960;
	const user = userEvent.setup();
	render(valueChart(points));
	return user;
}

function tabStops(group: string) {
	return within(screen.getByRole("group", { name: group }))
		.getAllByRole("button")
		.filter((b) => b.getAttribute("tabindex") === "0");
}

function described(group: string) {
	const id = screen
		.getByRole("group", { name: group })
		.getAttribute("aria-describedby");
	return id && document.getElementById(id)?.textContent;
}

/** Presses `keys`, then expects focus on `p`'s button. */
async function press(user: UserEvent, keys: string, p: ValuePoint) {
	await user.keyboard(keys);
	expect(document.activeElement).toBe(pointButton(p));
}

/** Tab leaves the points for the tags, and Shift+Tab comes back to `p`. */
async function tabToModelsAndBack(user: UserEvent, p: ValuePoint) {
	await user.tab();
	expect(screen.getByRole("group", { name: "Models" })).toContain(
		document.activeElement,
	);
	await user.tab({ shift: true });
	expect(document.activeElement).toBe(pointButton(p));
}

/** Pins the first entry. The other's name turns to the muted text colour,
 * which keeps its contrast, and never fades by opacity. */
function pinFirstEntry(first: HTMLElement, second: HTMLElement) {
	first.focus();
	fireEvent.click(first);
	expect(second.textContent).toBe(familyName(other.benchmark.family));
	expect(second.style.color).toBe("var(--muted)");
	expect(second.closest("[style*=opacity]")).toBeNull();
}

/** Renders the 3D chart; returns the spy on its camera turning. */
function renderTurnable() {
	const onAnglesChange = vi.fn<() => void>();
	render(
		<TradeoffChart
			series={timedSeries}
			angles={VIEW_PRESETS.perspective}
			onAnglesChange={onAnglesChange}
			view={view}
		/>,
	);
	return onAnglesChange;
}

/** A line's first two options. */
function twoEfforts() {
	const line = timedSeries.find((series) => series.points.length > 1);
	if (!line) throw new Error("fixture needs a line of two efforts");
	const [first, second] = line.points;
	return { line, first, second };
}

/** What a point scrolls to: older Firefox ignores a scroll to its group. */
function ringOf(point: ValuePoint) {
	return pointButton(point).querySelector("circle");
}

describe("InteractivePlot, keyboard groups", () => {
	it("makes the points one Tab stop and the tags another, entered where focus last was", async () => {
		const user = setup();
		expect(tabStops("Points")).toEqual([pointButton(cheap)]);
		expect(tabStops("Models")).toHaveLength(1);

		await user.tab();
		expect(document.activeElement).toBe(pointButton(cheap));
		await press(user, "{ArrowRight}", pricier);
		await tabToModelsAndBack(user, pricier);
	});

	it("steps through API and plan points on one model line", async () => {
		const { plan, api, next } = mixedLine();
		const user = setup([api, next, plan]);
		pointButton(api).focus();
		await press(user, "{ArrowDown}", next);
		await user.keyboard("{End}");
		const buttons = within(
			screen.getByRole("group", { name: "Points" }),
		).getAllByRole("button");
		expect(document.activeElement).toBe(
			buttons.find((b) => !b.getAttribute("aria-label")?.includes(" · API,")),
		);
	});
});

describe("InteractivePlot, keyboard groups", () => {
	it("moves along a line with Left, Right, Home and End, and across lines with Up and Down", async () => {
		const user = setup();
		pointButton(cheap).focus();
		await press(user, "{End}", pricier);
		await press(user, "{ArrowRight}", pricier);
		await press(user, "{Home}", cheap);
		await press(user, "{ArrowDown}", other);
		await user.keyboard("{ArrowUp}");
		expect(document.activeElement).toBe(pointButton(cheap));
	});

	it("previews the details of the point the arrow keys reach", async () => {
		const user = setup();
		await user.tab();
		await user.keyboard("{ArrowRight}");
		// The pricier effort scores 50 at $3 a task.
		expect(screen.getByRole("table").textContent).toContain("Score50.0Cost$3");
	});

	it("scrolls to all of a point or model name that the keyboard reaches", async () => {
		const user = setup();
		const scrolls = watchScrolls();
		await user.tab();
		expect(scrolls).toHaveBeenLastCalledWith(ringOf(cheap));
		await user.keyboard("{ArrowRight}");
		expect(scrolls).toHaveBeenLastCalledWith(ringOf(pricier));
		await user.tab();
		expect(scrolls).toHaveBeenLastCalledWith(
			document.activeElement?.querySelector("text"),
		);
	});

	it("still pins a point with Enter after arrowing to it", async () => {
		const user = setup();
		pointButton(cheap).focus();
		await user.keyboard("{ArrowRight}{Enter}");
		expect(screen.getByRole("button", { name: "Close details" })).toBeTruthy();
	});

	it("tells each group how to move through it", () => {
		setup();
		expect(described("Points")).toBe("Arrow keys move between points.");
		expect(described("Models")).toBe("Arrow keys move between models.");
	});
});

describe("InteractivePlot, keyboard groups", () => {
	it("moves between legend entries with the arrow keys", async () => {
		size.width = 390;
		const user = userEvent.setup();
		render(valueChart([cheap, other]));
		const legend = within(screen.getByRole("list", { name: "Models" }));
		const [first, second] = legend.getAllByRole("button");
		expect(legend.getAllByRole("button").map((b) => b.tabIndex)).toEqual([
			0, -1,
		]);
		pinFirstEntry(first, second);
		await user.keyboard("{ArrowDown}");
		expect(document.activeElement).toBe(second);
	});

	it("turns the 3D chart with the arrow keys only while the chart itself has focus", async () => {
		const user = setupWide();
		const onAnglesChange = renderTurnable();
		const { line, first, second } = twoEfforts();
		optionButton(line, first).focus();
		await user.keyboard("{ArrowRight}");
		expect(document.activeElement).toBe(optionButton(line, second));
		expect(onAnglesChange).not.toHaveBeenCalled();

		screen.getByRole("group", { name: /Arrow keys turn the chart/ }).focus();
		await user.keyboard("{ArrowRight}");
		expect(onAnglesChange).toHaveBeenCalledOnce();
	});
});
