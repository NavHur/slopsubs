// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { leaderboards, plans, samples } from "#/data";
import type { FamilyId } from "#/domain/model";
import { timedPoints } from "#/domain/tradeoffs";
import { valuePoints } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { parseViewSearch, selectedFamilies, selectedPlans } from "#/lib/view";
import { VIEW_PRESETS } from "./projection";
import { buildSeries, pricingStyles } from "./series";
import { TradeoffChart } from "./TradeoffChart";

vi.mock("./useChartRef", () => ({
	useChartRef: () => ({
		ref: () => {},
		element: { current: null },
		size: { width: 960, height: 620 },
	}),
}));

afterEach(cleanup);

/** The page's default timed options on the intelligence tab. */
function pagePoints() {
	const view = parseViewSearch({ benchmark: "intelligence" });
	const planIds = selectedPlans(view);
	const timed = timedPoints(
		valuePoints({
			benchmarks: leaderboards.intelligence.models,
			families: selectedFamilies(view),
			plans: plans.filter((p) => planIds.includes(p.id)),
			samples,
			showApi: true,
			hiddenEfforts: [],
		}),
	);
	const [first, ...rest] = timed;
	if (!first) throw new Error("the page plots no timed option");
	return [first, ...rest] as const;
}

const points = pagePoints();
const families = [...new Set(points.map((p) => p.benchmark.family))];

function mountChart() {
	render(
		<TradeoffChart
			points={points}
			pricings={pricingStyles(buildSeries(points))}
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
		expect(tag(other).getAttribute("opacity")).toBe("0.25");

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
