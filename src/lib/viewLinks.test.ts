import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import {
	chartLink,
	landingChart,
	linkedPinsOn,
	linkSearch,
	openChart,
	parseViewSearch,
	pinsPatch,
	pointRef,
} from "./view";

const view = parseViewSearch;

/** Two rows of today's data, which a refresh may drop, and a point on each. */
const [first, second] = leaderboards.intelligence.models;
const onPlan = `claude-max-20x.${first.id}`;
const onApi = `api.${second.id}`;

describe("pinned points in a link", () => {
	it("name a point by its line's pricing and its benchmark row", () => {
		expect(pointRef(`${first.family}@claude-max-20x`, first.id)).toBe(onPlan);
		expect(pointRef(`${second.family}@api`, second.id)).toBe(onApi);
	});

	it("put the pin and the held point on the chart the pin names", () => {
		const parsed = view({ pin: `tradeoffs.${onPlan}`, vs: onApi });
		expect(linkedPinsOn(parsed, "tradeoffs")).toEqual({
			pinned: onPlan,
			held: onApi,
		});
		expect(linkedPinsOn(parsed, "cost-vs-score")).toEqual({
			pinned: null,
			held: null,
		});
	});

	it("drop a pin on an unknown chart, pricing or row, and a malformed one", () => {
		for (const pin of [
			`nowhere.${onPlan}`,
			`ranked-cost.retired-plan.${first.id}`,
			"ranked-cost.claude-max-20x.retired-model",
			"ranked-cost.claude-max-20x",
			`ranked-cost.${onPlan}.extra`,
			42,
		]) {
			expect(view({ pin, vs: onApi })).toMatchObject({
				pin: undefined,
				vs: undefined,
			});
		}
		expect(
			view({ pin: `ranked-cost.${onPlan}`, vs: "api.retired-model" }).vs,
		).toBe(undefined);
	});

	it("hold nothing without a pin", () => {
		expect(view({ vs: onApi }).vs).toBeUndefined();
		expect(linkedPinsOn(view({ vs: onApi }), "cost-vs-score")).toEqual({
			pinned: null,
			held: null,
		});
	});
});

describe("writing pins to a link", () => {
	it("write a chart's pins in place of any other, and clear both on unpin", () => {
		expect(pinsPatch("cost-vs-score", { pinned: onPlan, held: null })).toEqual({
			pin: `cost-vs-score.${onPlan}`,
			vs: undefined,
		});
		expect(pinsPatch("cost-vs-score", { pinned: null, held: null })).toEqual({
			pin: undefined,
			vs: undefined,
		});
	});
});

describe("chartLink", () => {
	const page = "https://slopsubs.com/?benchmark=omniscience";

	it("opens at the chart, keeping the rest of the view", () => {
		expect(chartLink(`${page}&chart=tradeoffs`, "ranked-cost")).toBe(
			`${page}&chart=ranked-cost`,
		);
	});

	it("names the first chart too, so its link doesn't open at the top", () => {
		expect(chartLink(`${page}#charts`, "cost-vs-score")).toBe(
			`${page}&chart=cost-vs-score`,
		);
	});

	it("removes retired points and orphan comparisons from copies", () => {
		const pin = `tradeoffs.${onApi}`;
		const vs = `api.${first.id}`;
		for (const query of [`vs=${vs}`, `pin=tradeoffs.api.retired&vs=${vs}`]) {
			expect(chartLink(`${page}&${query}`, "tradeoffs")).toBe(
				`${page}&chart=tradeoffs`,
			);
		}
		expect(chartLink(`${page}&pin=${pin}&vs=api.retired`, "tradeoffs")).toBe(
			`${page}&pin=${pin}&chart=tradeoffs`,
		);
	});

	it("keeps the pin and its comparison on every chart's link", () => {
		const pinned = `${page}&pin=tradeoffs.${onApi}&vs=${onPlan}`;
		expect(chartLink(pinned, "tradeoffs")).toBe(`${pinned}&chart=tradeoffs`);
		expect(chartLink(pinned, "ranked-cost")).toBe(
			`${pinned}&chart=ranked-cost`,
		);
	});
});

describe("where a link opens the page", () => {
	const pin = `tradeoffs.${onApi}`;

	it("is the top, over the first chart, for one that names no chart", () => {
		const plain = view({ benchmark: "omniscience" });
		expect(landingChart(plain)).toBeUndefined();
		expect(openChart(plain)).toBe("cost-vs-score");
	});

	it("is the chart it names, even with a pin on another", () => {
		const linked = view({ pin, chart: "ranked-cost" });
		expect(landingChart(linked)).toBe("ranked-cost");
		expect(openChart(linked)).toBe("ranked-cost");
	});

	it("is the pin's chart when it names none", () => {
		expect(landingChart(view({ pin }))).toBe("tradeoffs");
		expect(openChart(view({ pin }))).toBe("tradeoffs");
	});

	it("is the top for an old link to the week, with the pin's chart open", () => {
		const week = view({ pin, chart: "plan-fit" });
		expect(landingChart(week)).toBeUndefined();
		expect(openChart(week)).toBe("tradeoffs");
		expect(openChart(view({ chart: "plan-fit" }))).toBe("cost-vs-score");
	});
});

/** The params that a link to this view has. */
function paramsOf(search: Parameters<typeof view>[0]): string[] {
	return Object.entries(linkSearch(view(search)))
		.filter(([, value]) => value !== undefined)
		.map(([param]) => param)
		.toSorted();
}

describe("a link to another page of the site", () => {
	const week = { any: true, amount: 640 };

	it("is a bare path for the default view", () => {
		expect(linkSearch(view({}))).toEqual({});
	});

	it("names only what isn't the default", () => {
		expect(paramsOf({ fit: week, promos: false })).toEqual(["fit", "promos"]);
	});

	it("says that the week picks, where a link that sets the charts wouldn't", () => {
		const charts = { plans: "auto", scale: "linear", fit: week };
		expect(paramsOf(charts)).toEqual(["families", "fit", "plans", "scale"]);
	});
});
