// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import { familyId, planId } from "#/domain/test-ids";
import type { ValuePoint, WeeklyAllowance } from "#/domain/value";
import { BENCHMARK_VIEWS, type BenchmarkView } from "#/lib/benchmarks";
import { familyColor } from "#/lib/families";
import { PointTooltip } from "./PointTooltip";

const opus = familyId("claude-opus-5-5");

const point: ValuePoint = {
	lineKey: `${opus}@api`,
	benchmark: {
		id: `${opus}-max`,
		family: opus,
		name: "Claude Opus 5.5",
		lab: "anthropic",
		labName: "Anthropic",
		deprecated: false,
		effort: "max",
		effortLabel: "max",
		effortOrder: 0,
		score: 45.45,
		costPerTaskUsd: 12.821,
		tokensPerTask: 201919,
		secondsPerTask: 711.4,
		inputPricePerMTokUsd: 5,
		outputPricePerMTokUsd: 25,
	},
	score: 45.45,
	costPerTaskUsd: 12.821,
	pricing: { kind: "api" },
};

const plan: Plan = {
	id: planId("claude-max-20x"),
	vendor: "Anthropic",
	lab: "anthropic",
	label: "Max 20x",
	monthlyPriceUsd: 200,
	harnesses: ["Claude Code"],
	families: [opus],
	limits: "weekly cap",
	includedApiCreditUsd: 0,
	allowanceKind: "rate-window",
	thirdPartyHarnessAllowed: false,
	confidence: "primary",
	sourceUrl: "https://example.com/pricing",
	reportedCap: null,
	publishedAllowance: null,
	weeklyShareByFamily: {},
	maxEffortByFamily: {},
	promotionByFamily: {},
};

function tooltipHtml(
	view: BenchmarkView,
	shown: ValuePoint = point,
	selected: ValuePoint | null = null,
) {
	return renderToStaticMarkup(
		<PointTooltip
			shown={{ point: shown, at: { x: 0, y: 0 } }}
			selected={selected && { point: selected, at: { x: 0, y: 0 } }}
			plot={{ left: 56, top: 28, width: 564, height: 520 }}
			bounds={{ width: 800, height: 600 }}
			pinned={false}
			onClose={vi.fn<() => void>()}
			compare={{ armed: false, toggle: vi.fn<() => void>() }}
			view={view}
		/>,
	);
}

function tooltipText(
	view: BenchmarkView,
	shown: ValuePoint = point,
	selected: ValuePoint | null = null,
) {
	return tooltipHtml(view, shown, selected).replace(/<[^>]+>/g, " ");
}

function onUltra(
	share: number,
	fillsFaster: WeeklyAllowance["fillsFaster"] = null,
): ValuePoint {
	const allowance: WeeklyAllowance = {
		apiUsd: 100 * share,
		capApiUsd: 100,
		basis: "estimated",
		source: "estimate",
		by: "Theo",
		share,
		fillsFaster,
	};
	return {
		...point,
		costPerTaskUsd: point.benchmark.costPerTaskUsd / 3,
		pricing: { kind: "plan", plan, allowance, valueMultiple: 3 },
	};
}

const cheaper: ValuePoint = {
	...point,
	score: 36.36,
	costPerTaskUsd: 3.2052,
	benchmark: {
		...point.benchmark,
		id: `${opus}-low`,
		effortLabel: "low",
		tokensPerTask: null,
		secondsPerTask: 355.7,
	},
};
/** The card's text for `point` compared with `cheaper`. */
function comparisonText() {
	return tooltipText(BENCHMARK_VIEWS.intelligence, point, cheaper).replace(
		/\s+/g,
		" ",
	);
}

describe("point tooltip", () => {
	it("shows per-task metrics in the same table format as a comparison", () => {
		const document = new DOMParser().parseFromString(
			tooltipHtml(BENCHMARK_VIEWS.intelligence),
			"text/html",
		);
		const table = document.querySelector("table");
		expect(
			Array.from(
				table?.querySelectorAll('thead th[scope="col"]') ?? [],
				(header) => header.textContent,
			),
		).toEqual(["Per task", "Value"]);
		expect(
			Array.from(table?.querySelectorAll("tbody tr") ?? [], (row) => [
				row.querySelector('th[scope="row"]')?.textContent,
				row.querySelector("td")?.textContent,
			]),
		).toEqual([
			["Score", "45.5"],
			["Cost", "$12.82"],
			["Tokens", "202K"],
			["Time", "11m 51s"],
		]);
	});

	it("labels a plan point's cost as Effective cost", () => {
		const text = tooltipText(BENCHMARK_VIEWS.intelligence, onUltra(1)).replace(
			/\s+/g,
			" ",
		);
		expect(text).toContain("Effective cost $4.27");
		expect(text).toContain("3.0× cheaper than API ($12.82)");
	});

	it("names FrontierCode's token count as output tokens", () => {
		const text = tooltipText(BENCHMARK_VIEWS.frontiercode).replace(/\s+/g, " ");
		expect(text).toContain("Per task");
		expect(text).toContain("Output tokens 202K");
		expect(text).not.toContain("Output tokens per task");
	});
});

describe("point tooltip", () => {
	it("leaves out the time where the benchmark did not time the task", () => {
		const untimed = {
			...point,
			benchmark: { ...point.benchmark, secondsPerTask: null },
		};
		expect(tooltipText(BENCHMARK_VIEWS.intelligence, untimed)).not.toContain(
			"Time",
		);
	});
});

describe("point tooltip", () => {
	it("says when the plan holds the model to part of its weekly cap", () => {
		expect(tooltipText(BENCHMARK_VIEWS.intelligence, onUltra(0.5))).toMatch(
			/Up to half the weekly cap/,
		);
	});

	it("says how much faster the model fills the cap than the plan's fullest model", () => {
		const fable = onUltra(0.5, { times: 2.43, than: opus });
		expect(tooltipText(BENCHMARK_VIEWS.intelligence, fable)).toMatch(
			/Fills the cap 2\.4× faster than Opus 5\.5/,
		);
	});

	it("leaves out the cap note when the model may use the whole cap", () => {
		expect(tooltipText(BENCHMARK_VIEWS.intelligence, onUltra(1))).not.toMatch(
			/weekly cap/,
		);
	});

	it("says what a credit plan's credit buys", () => {
		const allowance: WeeklyAllowance = {
			apiUsd: 3.46,
			capApiUsd: 3.46,
			basis: "published",
			source: "$15 of usage at list price for $10",
			share: 1,
			fillsFaster: null,
		};
		const onCopilot: ValuePoint = {
			...point,
			pricing: {
				kind: "plan",
				plan: { ...plan, allowanceKind: "credit" },
				allowance,
				valueMultiple: 1.5,
			},
		};
		expect(tooltipText(BENCHMARK_VIEWS.intelligence, onCopilot)).toContain(
			"Credit plan: $15 of usage at list price for $10",
		);
		expect(tooltipText(BENCHMARK_VIEWS.intelligence, onUltra(1))).not.toContain(
			"Credit plan",
		);
	});
});

describe("point tooltip", () => {
	it("uses the brand colour only for the model's dot, never its name", () => {
		const html = tooltipHtml(BENCHMARK_VIEWS.intelligence);
		const brand = familyColor(opus);
		const dot = html.match(
			/<svg aria-hidden="true"[^>]*><circle[^>]*fill="([^"]*)"/,
		);
		expect(dot?.[1]).toBe(brand);
		expect(html.split(brand)).toHaveLength(2);
	});
});

describe("point tooltip", () => {
	describe("compared with a selected point", () => {
		it("keeps the hovered point's usual header", () => {
			expect(comparisonText()).toMatch(
				/^ ?Opus 5\.5 max · Pay per token \(API\)/,
			);
		});

		it("heads each column with its point, selected first", () => {
			expect(comparisonText()).toMatch(
				/Per task Selected: Opus 5\.5 low · API Compared: Opus 5\.5 max · API Change/,
			);
		});

		it("gives a score's change in points", () => {
			expect(comparisonText()).toMatch(/Score 36\.4 45\.5 \+9\.1 pts/);
		});
	});
});

describe("point tooltip", () => {
	describe("compared with a selected point", () => {
		it("says which way a cost or time moved instead of a bare ratio", () => {
			expect(comparisonText()).toMatch(/Cost \$3\.21 \$12\.82 4\.0× pricier/);
			expect(comparisonText()).toMatch(/Time 5m 56s 11m 51s 2\.0× slower/);
		});

		it("marks a figure only one point has instead of dividing by it", () => {
			expect(comparisonText()).toMatch(/Tokens — 202K — /);
		});

		it("leaves out the plan note and source to stay on the table", () => {
			const text = tooltipText(
				BENCHMARK_VIEWS.intelligence,
				onUltra(1),
				cheaper,
			);
			expect(text).not.toMatch(/than API/);
			expect(text).not.toContain("Artificial Analysis");
		});

		it("calls figures that round to the same multiple the same", () => {
			const twin = { ...cheaper, costPerTaskUsd: 3.25 };
			const html = tooltipText(BENCHMARK_VIEWS.intelligence, twin, cheaper);
			expect(html.replace(/\s+/g, " ")).toMatch(/\$3\.21 \$3\.25 Same/);
		});
	});
});

function pinnedCard(selected: ValuePoint | null, toggle = vi.fn<() => void>()) {
	return render(
		<PointTooltip
			shown={{ point, at: { x: 0, y: 0 } }}
			selected={selected && { point: selected, at: { x: 0, y: 0 } }}
			plot={{ left: 56, top: 28, width: 564, height: 520 }}
			bounds={{ width: 800, height: 600 }}
			pinned
			onClose={vi.fn<() => void>()}
			compare={{ armed: false, toggle }}
			view={BENCHMARK_VIEWS.intelligence}
		/>,
	);
}

describe("pinned point details", () => {
	afterEach(cleanup);

	it("says how to keep a comparison, and offers touch a button for it", () => {
		const toggle = vi.fn<() => void>();
		pinnedCard(null, toggle);
		expect(
			screen.getByText(
				"Shift-click or Shift+Enter another point to keep the comparison",
			),
		).toBeDefined();
		fireEvent.click(screen.getByRole("button", { name: "Compare with…" }));
		expect(toggle).toHaveBeenCalledOnce();
	});

	it("drops the hint once a comparison shows", () => {
		pinnedCard({ ...point, lineKey: `${opus}@claude-max-20x` });
		expect(
			screen.queryByText(/Shift-click or Shift\+Enter another point/),
		).toBeNull();
		expect(screen.queryByRole("button", { name: "Compare with…" })).toBeNull();
	});
});
