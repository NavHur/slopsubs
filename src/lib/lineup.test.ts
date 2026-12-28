import { describe, expect, it } from "vite-plus/test";
import {
	apiUsd,
	fable,
	max,
	opus,
	plan,
	pro,
	recommend,
	reported,
	small,
	tasks,
} from "#/domain/recommend-test-fixtures";
import {
	columnsAcross,
	isEstimate,
	lineupColumns,
	lineupHeights,
} from "./lineup";

const unsized = plan("unsized", { monthlyPriceUsd: 8 });

describe("the compared plans' columns", () => {
	it("stand cheapest first, and the larger first at one price", () => {
		const twin = plan("twin", { reportedCap: reported({ [opus]: 900 }) });
		const plans = [max, pro, twin, small];
		const columns = lineupColumns(plans, recommend(plans, apiUsd(5, [opus])));
		expect(columns.map(({ plan: { label } }) => label)).toEqual([
			"small",
			"twin",
			"pro",
			"max",
		]);
	});

	it("say how each plan does on the week, whatever the budget", () => {
		const lacking = plan("lacking", { families: [fable] });
		const plans = [unsized, lacking, pro, max];
		const week = { ...apiUsd(1000, [opus]), monthlyBudgetUsd: 1 };
		const columns = lineupColumns(plans, recommend(plans, week));
		const said = columns.map(({ kind, plan: { label } }) => [label, kind]);
		expect(Object.fromEntries(said)).toEqual({
			unsized: "unsized",
			lacking: "gap",
			pro: "sized",
			max: "sized",
		});
	});

	it("carry what the rest of the week costs once a plan runs out", () => {
		const result = recommend([pro], apiUsd(600, [opus]));
		const [column] = lineupColumns([pro], result);
		// Half of $600 a week is left, over 52/12 weeks a month.
		expect(column).toMatchObject({
			verdict: { kind: "short", restUsdPerMonth: 1300 },
		});
	});

	it("have no verdict when the week has no price", () => {
		const result = recommend([pro], tasks(10, [opus], "none"));
		expect(lineupColumns([pro], result)).toEqual([
			{ kind: "unpriced", plan: pro },
		]);
	});
});

it("tells an estimated size from a published one", () => {
	const sure = plan("sure", {
		publishedAllowance: {
			url: "https://example.com/prices",
			basis: "The pricing page",
			apiUsdPerMonthByFamily: { [opus]: 1300 },
		},
	});
	const plans = [pro, sure, unsized];
	const columns = lineupColumns(plans, recommend(plans, apiUsd(5, [opus])));
	const estimated = columns.filter(isEstimate);
	expect(estimated.map((column) => column.plan.label)).toEqual(["pro"]);
});

describe("how tall the lineup's boxes stand", () => {
	it("is to one scale, the largest box the tallest", () => {
		const [half, whole] = lineupHeights([
			{ name: "Half", weeks: 2 },
			{ name: "Whole", weeks: 4 },
		]);
		expect([half.box, whole.box]).toEqual([0.5, 1]);
		expect([half.week, whole.week]).toEqual([0.25, 0.25]);
	});

	it("has the week as the tallest when no box holds it", () => {
		expect(lineupHeights([{ name: "Small", weeks: 0.25 }])).toEqual([
			{ box: 0.25, week: 1, name: "week" },
		]);
	});

	it("draws the week without a box for paying per token", () => {
		const [, token] = lineupHeights([
			{ name: "Whole", weeks: 2 },
			{ name: "Pay per token", weeks: 0 },
		]);
		expect(token).toMatchObject({ box: 0, week: 0.5 });
	});

	it("draws neither for a plan with no known size", () => {
		expect(lineupHeights([{ name: "Unknown", weeks: null }])).toEqual([
			{ box: 0, week: 0, name: "over" },
		]);
	});
});

/** Where the first of two plans, the other of which holds four weeks, has room
 * for its name. */
function placeOf(name: string, weeks: number) {
	return lineupHeights([
		{ name, weeks },
		{ name: "Whole", weeks: 4 },
	])[0].name;
}

describe("where a plan's name stands in the lineup", () => {
	it("is in its own box while that has room for it", () => {
		expect(placeOf("Pro", 4)).toBe("box");
		expect(placeOf("Pro", 1.2)).toBe("box");
	});

	it("is over a box too low for it", () => {
		expect(placeOf("Pro", 0.8)).toBe("over");
		expect(placeOf("Large Longer Longest Pro", 1.2)).toBe("over");
	});

	it("is in the week when that stands far enough over the box", () => {
		const [low, high] = [0.2, 0.7].map(
			(weeks) => lineupHeights([{ name: "Pro", weeks }])[0].name,
		);
		expect([low, high]).toEqual(["week", "box"]);
	});
});

describe("how many columns stand side by side", () => {
	it.each([
		[1, 2, 2],
		[2, 2, 2],
		[3, 2, 2],
		[3, 3, 3],
		[4, 3, 2],
		[9, 3, 3],
		[1, 5, 3],
		[4, 5, 4],
		[6, 5, 3],
		[7, 5, 4],
		[11, 5, 4],
	])("is, for %i plans where %i fit, %i", (count, room, across) => {
		expect(columnsAcross(count, room)).toBe(across);
	});
});
