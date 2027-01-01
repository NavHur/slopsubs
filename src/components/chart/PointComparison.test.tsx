import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { familyId } from "#/domain/test-ids";
import type { ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { PointComparison } from "./PointComparison";

const family = familyId("claude-opus-5-5");

function pointWith(
	costPerTaskUsd: number,
	{ score = 45, tokens = 200000, seconds = 700 } = {},
): ValuePoint {
	return {
		lineKey: `${family}@api`,
		benchmark: {
			id: `${family}-max`,
			family,
			name: "Claude Opus 5.5",
			lab: "anthropic",
			labName: "Anthropic",
			deprecated: false,
			effort: "max",
			effortLabel: "max",
			effortOrder: 0,
			score,
			costPerTaskUsd,
			tokensPerTask: tokens,
			secondsPerTask: seconds,
			inputPricePerMTokUsd: 5,
			outputPricePerMTokUsd: 25,
		},
		score,
		costPerTaskUsd,
		pricing: { kind: "api" },
	};
}

function render() {
	return renderToStaticMarkup(
		<PointComparison
			selected={pointWith(1000)}
			hovered={pointWith(1)}
			view={BENCHMARK_VIEWS.intelligence}
		/>,
	);
}

// Whether the table fits a phone is checked in a browser, against the build:
// `bun run check-comparison-fit`. These pin what that relies on.
describe("comparison table columns", () => {
	it("take their content's width, not fixed widths", () => {
		const html = render();
		expect(html).not.toContain("<col");
		expect(html).not.toContain("table-fixed");
	});

	it("keep figures and change chips on one line, and let labels and heads wrap", () => {
		const html = render();
		expect(html.match(/<td class="[^"]*whitespace-nowrap/g)).toHaveLength(8);
		const chip = html.match(/<span class="[^"]*">1000× cheaper/);
		expect(chip?.[0]).toContain("whitespace-nowrap");
		expect(html.match(/<th[^>]*whitespace-nowrap/g)).toBeNull();
	});
});

type Metric = "score" | "cost" | "tokens" | "seconds";

const view = BENCHMARK_VIEWS.intelligence;
const LABELS = {
	score: "Score",
	cost: "Cost",
	tokens: view.tokensLabel.replace(/ per task$/, ""),
	seconds: "Time",
} satisfies Record<Metric, string>;

/** What a visitor reads in one row: the two figures and the change chip. */
function rowFor(metric: Metric, selected: number, hovered: number) {
	function point(value: number) {
		const { cost = 1, ...figures }: Partial<Record<Metric, number>> = {
			[metric]: value,
		};
		return pointWith(cost, figures);
	}
	const html = renderToStaticMarkup(
		<PointComparison
			selected={point(selected)}
			hovered={point(hovered)}
			view={view}
		/>,
	);
	for (const [row] of html.matchAll(/<tr[^>]*>[\s\S]*?<\/tr>/g)) {
		const [label, a, b, chip] = [
			...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g),
		].map(([, cell = ""]) => cell.replace(/<[^>]+>/g, "").trim());
		if (label === LABELS[metric]) return { a, b, chip };
	}
	throw new Error(`no ${LABELS[metric]} row rendered`);
}

describe("score change chip", () => {
	it.each([
		[23.06, 23.11, "23.1", "23.1", "Same"],
		[31.65, 31.55, "31.6", "31.6", "Same"],
		[65.52, 65.558, "65.5", "65.6", "+0.1 pts"],
	])("agrees with the shown figures: %s against %s", (x, y, a, b, chip) => {
		expect(rowFor("score", x, y)).toEqual({ a, b, chip });
	});
});

describe("cost and time change chips", () => {
	it.each([
		["cost", 0.10602, 0.11383, "$0.106", "$0.114", "1.1× pricier"],
		["cost", 0.11383, 0.10602, "$0.114", "$0.106", "1.1× cheaper"],
		["cost", 0.0166, 0.01749, "$0.0166", "$0.0175", "1.1× pricier"],
		["cost", 0.0145, 0.0154, "$0.0145", "$0.0154", "1.1× pricier"],
		["cost", 0.10501, 0.1104, "$0.105", "$0.110", "1.1× pricier"],
		// Exactly 1.05×, which divides to just under it one way round.
		["cost", 0.128, 0.1344, "$0.128", "$0.134", "1.1× pricier"],
		["cost", 0.1344, 0.128, "$0.134", "$0.128", "1.1× cheaper"],
		["seconds", 2.9, 3.3, "2.9s", "3.3s", "1.1× slower"],
		["seconds", 3, 3.4, "3.0s", "3.4s", "1.1× slower"],
		["seconds", 1.16, 1.24, "1.16s", "1.24s", "1.1× slower"],
		// Figures that already differ, or make no claim, print as usual.
		["cost", 0.12, 0.14, "$0.12", "$0.14", "1.2× pricier"],
		["cost", 0.11, 0.111, "$0.11", "$0.11", "Same"],
	] as const)("%s %s against %s", (metric, x, y, a, b, chip) => {
		expect(rowFor(metric, x, y)).toEqual({ a, b, chip });
	});
});

/** Figures across each format's range, each set beside close neighbours. */
const GRID_BASES = {
	score: [0.04, 23.06, 31.55, 65.52, 1499.96],
	cost: [0.000104, 0.0095, 0.0166, 0.10501, 0.10602, 0.955, 1.14, 120, 2000],
	tokens: [1, 999.4, 12345, 999_499, 1_234_567],
	seconds: [0.4, 1.16, 2.9, 9.6, 42.4, 58.9, 599, 3599, 7200],
} satisfies Record<Metric, readonly number[]>;
const GRID_RATIOS = [1, 1.001, 1.02, 1.049, 1.05, 1.06, 1.074, 1.1, 1.14, 1.5];

/** Each base beside each neighbour, both ways round. */
function gridPairs(metric: Metric) {
	return GRID_BASES[metric].flatMap((base) =>
		GRID_RATIOS.flatMap((ratio) => [
			[base, base * ratio] as const,
			[base * ratio, base] as const,
		]),
	);
}

/** The grid's rows whose chip names a direction. */
function directionalRows(metric: Metric) {
	return gridPairs(metric)
		.map(([x, y]) => rowFor(metric, x, y))
		.filter(({ chip }) => chip !== "Same" && chip !== "—");
}

describe("identical shown figures", () => {
	it.each(["score", "cost", "tokens", "seconds"] as const)(
		"never carry a directional %s chip",
		(metric) => {
			const rows = directionalRows(metric);
			expect(rows.filter(({ a, b }) => a === b)).toEqual([]);
			expect(rows.length).toBeGreaterThan(0);
		},
	);
});

describe("comparison column heads", () => {
	it("show the whole effort and pricing line, since a tooltip title cannot appear", () => {
		const html = renderToStaticMarkup(
			<PointComparison
				selected={pointWith(1000)}
				hovered={pointWith(1)}
				view={BENCHMARK_VIEWS.intelligence}
			/>,
		);
		const details = html.match(/<span class="[^"]*">max · API<\/span>/g);
		expect(details).toHaveLength(2);
		expect(details?.join("")).not.toContain("truncate");
		expect(html).not.toContain("title=");
	});
});
