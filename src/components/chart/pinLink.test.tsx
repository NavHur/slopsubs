// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { buildSeries } from "#/lib/series";
import { type LinkedPins, NO_LINKED_PINS, pointRef } from "#/lib/view";
import { PinLinkContext } from "./pinLink";
import { RangeChart } from "./RangeChart";
import type { RangeGroup } from "./rangeRows";
import { stubChartSize } from "./stubChartSize";
import { ValueChart } from "./ValueChart";

const size = { width: 960, height: 620 };

beforeEach(() => stubChartSize(size));
afterEach(cleanup);

/** An API point of the nth family on the leaderboard, its own line. */
function apiPoint(n: number, score: number): ValuePoint {
	const { models } = leaderboards.intelligence;
	const family = [...new Set(models.map((m) => m.family))][n];
	const model = models.find((m) => m.family === family);
	if (!model) throw new Error(`the leaderboard needs ${n + 1} families`);
	return {
		lineKey: `${family}@api`,
		score,
		costPerTaskUsd: n + 1,
		benchmark: { ...model, score, costPerTaskUsd: n + 1 },
		pricing: { kind: "api" },
	};
}

const points = [apiPoint(0, 50), apiPoint(1, 40), apiPoint(2, 30)];
const [first, second, third] = points;
function refOf(p: ValuePoint) {
	return pointRef(p.lineKey, p.benchmark.id);
}
const series = buildSeries(
	points.map((p) => ({
		key: p.lineKey,
		family: p.benchmark.family,
		pricing: p.pricing,
		points: [p],
	})),
);

/** A page link holding the chart's pins, and every rewrite of them. */
function Linked({
	initial,
	writes,
	children,
}: {
	initial: LinkedPins;
	writes: LinkedPins[];
	children: ReactNode;
}) {
	const [pins, setPins] = useState(initial);
	function onChange(next: LinkedPins) {
		writes.push(next);
		setPins(next);
	}
	return (
		<PinLinkContext value={{ ...pins, onChange }}>{children}</PinLinkContext>
	);
}

function valueChart(initial: LinkedPins) {
	const writes: LinkedPins[] = [];
	const [line, ...rest] = series;
	if (!line) throw new Error("the fixture draws a line");
	render(
		<Linked initial={initial} writes={writes}>
			<ValueChart
				series={[line, ...rest]}
				scale="log"
				showPareto={false}
				showLabels
				benchmark={BENCHMARK_VIEWS.intelligence}
			/>
		</Linked>,
	);
	return writes;
}

function pointButton(p: ValuePoint) {
	return screen.getByRole("button", {
		name: new RegExp(`^${familyName(p.benchmark.family)} · API, `),
	});
}
function card() {
	return screen.queryByRole("button", { name: "Close details" });
}

describe("a chart's pins in the page's link", () => {
	it("opens the linked point's details, and writes nothing back", () => {
		const writes = valueChart({ pinned: refOf(second), held: null });
		expect(card()).not.toBeNull();
		expect(
			screen.getByText(/Shift-click or Shift\+Enter another point/),
		).toBeDefined();
		expect(writes).toEqual([]);
	});

	it("opens the linked comparison of the held point against the pin", () => {
		valueChart({ pinned: refOf(first), held: refOf(third) });
		function expectComparison() {
			const [, pin, held] = screen.getAllByRole("columnheader");
			expect(pin.textContent).toContain(familyName(first.benchmark.family));
			expect(screen.getByRole("columnheader", { name: /^Compared/ })).toBe(
				held,
			);
			expect(held.textContent).toContain(familyName(third.benchmark.family));
			expect(card()).not.toBeNull();
		}
		expectComparison();
		for (const point of [first, second]) {
			fireEvent.mouseEnter(pointButton(point));
			expectComparison();
			fireEvent.mouseLeave(pointButton(point));
		}
	});

	it("writes a pin, a hold and an unpin to the link", () => {
		const writes = valueChart(NO_LINKED_PINS);
		fireEvent.click(pointButton(first));
		fireEvent.click(pointButton(second), { shiftKey: true });
		fireEvent.click(screen.getByRole("button", { name: "Close details" }));
		expect(writes).toEqual([
			{ pinned: refOf(first), held: null },
			{ pinned: refOf(first), held: refOf(second) },
			NO_LINKED_PINS,
		]);
	});

	it("opens a link to a point the chart no longer has with no pin, and clears it", () => {
		const writes = valueChart({ pinned: "api.retired-model", held: null });
		expect(card()).toBeNull();
		expect(writes).toEqual([NO_LINKED_PINS]);
	});
});

it("tells a screen reader which of a chart's points are pinned and compared", () => {
	valueChart({ pinned: refOf(first), held: refOf(third) });
	const pressed = [first, second, third].map((point) =>
		pointButton(point).getAttribute("aria-pressed"),
	);
	expect(pressed).toEqual(["true", "false", "true"]);
});

const groups: RangeGroup[] = [
	{
		id: "ranked",
		rows: [
			{
				id: "opus@api",
				label: "Opus",
				color: "red",
				footing: "plan",
				dots: [
					{ id: "opus-low", label: "low", value: 1 },
					{ id: "opus-high", label: "high", value: 4 },
				],
			},
		],
	},
];
const units = { format: String, axisLabel: "Cost", spoken: "per task" };

function rangeChart(initial: LinkedPins) {
	const writes: LinkedPins[] = [];
	render(
		<Linked initial={initial} writes={writes}>
			<RangeChart groups={groups} units={units} />
		</Linked>,
	);
	return writes;
}
function dot(label: string) {
	return screen.getByRole("button", { name: new RegExp(`^${label}:`) });
}

describe("a range chart's pin in the page's link", () => {
	it("pins the linked dot and reads its figure in the row", () => {
		rangeChart({ pinned: "api.opus-high", held: null });
		expect(dot("high").getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByText("high 4")).toBeDefined();
	});

	it("keeps a clicked dot's reading after the pointer leaves, until clicked again", () => {
		const writes = rangeChart(NO_LINKED_PINS);
		fireEvent.mouseEnter(dot("low"));
		fireEvent.click(dot("low"));
		fireEvent.mouseLeave(dot("low"));
		expect(screen.getByText("low 1")).toBeDefined();
		fireEvent.click(dot("low"));
		expect(screen.getByText("1–4")).toBeDefined();
		expect(writes).toEqual([
			{ pinned: "api.opus-low", held: null },
			NO_LINKED_PINS,
		]);
	});
});
