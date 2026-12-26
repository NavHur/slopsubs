import { describe, expect, it } from "vite-plus/test";
import {
	chartLink,
	initialSection,
	landingChart,
	linkedPinsOn,
	openChart,
	parseViewSearch,
	pinsPatch,
	pointRef,
	sectionLink,
	sectionParam,
	sectionView,
} from "./view";

const view = parseViewSearch;

const fable = "claude-max-20x.claude-fable-5-2-high";
const sol = "api.gpt-6-1-sol-xhigh";

describe("pinned points in a link", () => {
	it("name a point by its line's pricing and its benchmark row", () => {
		expect(
			pointRef("claude-fable-5-2@claude-max-20x", "claude-fable-5-2-high"),
		).toBe(fable);
		expect(pointRef("gpt-6-1-sol@api", "gpt-6-1-sol-xhigh")).toBe(sol);
	});

	it("put the pin and the held point on the chart the pin names", () => {
		const parsed = view({ pin: `tradeoffs.${fable}`, vs: sol });
		expect(linkedPinsOn(parsed, "tradeoffs")).toEqual({
			pinned: fable,
			held: sol,
		});
		expect(linkedPinsOn(parsed, "cost-vs-score")).toEqual({
			pinned: null,
			held: null,
		});
	});

	it("drop a pin on an unknown chart, pricing or row, and a malformed one", () => {
		for (const pin of [
			`nowhere.${fable}`,
			"ranked-cost.retired-plan.claude-fable-5-2-high",
			"ranked-cost.claude-max-20x.retired-model",
			"ranked-cost.claude-max-20x",
			`ranked-cost.${fable}.extra`,
			42,
		]) {
			expect(view({ pin, vs: sol })).toMatchObject({
				pin: undefined,
				vs: undefined,
			});
		}
		expect(
			view({ pin: `ranked-cost.${fable}`, vs: "api.retired-model" }).vs,
		).toBe(undefined);
	});

	it("hold nothing without a pin", () => {
		expect(view({ vs: sol }).vs).toBeUndefined();
		expect(linkedPinsOn(view({ vs: sol }), "cost-vs-score")).toEqual({
			pinned: null,
			held: null,
		});
	});
});

describe("writing pins to a link", () => {
	it("write a chart's pins in place of any other, and clear both on unpin", () => {
		expect(pinsPatch("cost-vs-score", { pinned: fable, held: null })).toEqual({
			pin: `cost-vs-score.${fable}`,
			vs: undefined,
		});
		expect(pinsPatch("cost-vs-score", { pinned: null, held: null })).toEqual({
			pin: undefined,
			vs: undefined,
		});
	});
});

describe("sectionLink", () => {
	const page = "https://slopsubs.com/?benchmark=omniscience";

	it("lands on the section, keeping the rest of the view", () => {
		expect(sectionLink(`${page}&chart=tradeoffs`, "ranked-cost")).toBe(
			`${page}&chart=ranked-cost`,
		);
	});

	it("removes retired points and orphan comparisons from copies", () => {
		const pin = "tradeoffs.api.gpt-6-1-sol-xhigh";
		const vs = "api.claude-fable-5-2";
		for (const query of [`vs=${vs}`, `pin=tradeoffs.api.retired&vs=${vs}`]) {
			expect(sectionLink(`${page}&${query}`, "tradeoffs")).toBe(
				`${page}&chart=tradeoffs`,
			);
		}
		expect(sectionLink(`${page}&pin=${pin}&vs=api.retired`, "tradeoffs")).toBe(
			`${page}&pin=${pin}&chart=tradeoffs`,
		);
	});

	it("keeps the page pin and comparison across sections", () => {
		const pinned = `${page}&pin=tradeoffs.api.gpt-6-1-sol-xhigh&vs=api.claude-fable-5-2`;
		expect(sectionLink(pinned, "tradeoffs")).toBe(`${pinned}&chart=tradeoffs`);
		expect(sectionLink(pinned, "ranked-cost")).toBe(
			`${pinned}&chart=ranked-cost`,
		);
	});
});

describe("sectionView", () => {
	const pin = "tradeoffs.api.gpt-6-1-sol-xhigh";
	const vs = "api.claude-fable-5-2";
	const compared = view({ benchmark: "omniscience", pin, vs });

	it("opens a section with the pin and its comparison", () => {
		expect(sectionView(compared, "plan-fit")).toEqual({
			...compared,
			chart: "plan-fit",
		});
		expect(sectionView(compared, "ranked-cost")).toEqual({
			...compared,
			chart: "ranked-cost",
		});
	});

	it("leaves the first section implicit without a pin", () => {
		const plain = view({ benchmark: "omniscience", chart: "tradeoffs" });
		expect(sectionView(plain, "plan-fit").chart).toBeUndefined();
		const page = "https://slopsubs.com/?benchmark=omniscience&chart=tradeoffs";
		const copied = new URL(sectionLink(page, "plan-fit"));
		expect(copied.searchParams.has("chart")).toBe(false);
	});

	it("opens the same view as the section's copied link", () => {
		const page = `https://slopsubs.com/?benchmark=omniscience&pin=${pin}&vs=${vs}&chart=tradeoffs`;
		const copied = new URL(sectionLink(page, "plan-fit")).searchParams;
		expect(view(Object.fromEntries(copied))).toEqual(
			sectionView(compared, "plan-fit"),
		);
	});
});

describe("the section a link opens on", () => {
	it("keeps plan-fit in the link while a pin is set", () => {
		const pin = "tradeoffs.api.gpt-6-1-sol-xhigh";
		const chart = sectionParam("plan-fit", pin);
		expect(initialSection(view({ pin, chart }))).toBe("plan-fit");
		expect(sectionParam("plan-fit", undefined)).toBeUndefined();
	});

	it("targets the pin unless a section is explicit", () => {
		const pin = "tradeoffs.api.gpt-6-1-sol-xhigh";
		expect(initialSection(view({ pin }))).toBe("tradeoffs");
		expect(initialSection(view({ pin, chart: "ranked-cost" }))).toBe(
			"ranked-cost",
		);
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
		const pin = "tradeoffs.api.gpt-6-1-sol-xhigh";
		const vs = "api.claude-fable-5-2";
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
		const pinned = `${page}&pin=tradeoffs.api.gpt-6-1-sol-xhigh&vs=api.claude-fable-5-2`;
		expect(chartLink(pinned, "tradeoffs")).toBe(`${pinned}&chart=tradeoffs`);
		expect(chartLink(pinned, "ranked-cost")).toBe(
			`${pinned}&chart=ranked-cost`,
		);
	});
});

describe("where a link opens the page", () => {
	const pin = "tradeoffs.api.gpt-6-1-sol-xhigh";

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
