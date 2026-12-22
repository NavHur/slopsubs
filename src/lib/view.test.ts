import { describe, expect, it } from "vite-plus/test";
import type { FamilyId, PlanId } from "#/domain/model";
import { familyMatches } from "./families";
import {
	allSelected,
	FRONTIER_FAMILIES,
	frontierTier,
	hiddenReasoning,
	isDefaultModelsView,
	initialSection,
	sectionParam,
	linkedPinsOn,
	NOTABLE_FAMILIES,
	pinsPatch,
	planToggled,
	pointRef,
	sectionLink,
	sectionView,
	selectedFamilies,
	selectedPlans,
	toggledGroup,
	parseViewSearch,
} from "./view";

const opus = "claude-opus-5-6" as FamilyId;
const haiku = "claude-haiku-5-5" as FamilyId;
const kimi = "kimi-k3" as FamilyId;
const view = (search: object) => parseViewSearch(search);

describe("hiddenReasoning", () => {
	it("hides only the non-reasoning variant by default", () => {
		expect(hiddenReasoning(view({}))).toEqual(["none"]);
	});

	it("reads the hidden efforts from the URL, including none hidden", () => {
		expect(hiddenReasoning(view({ hideReasoning: ["max", "low"] }))).toEqual([
			"max",
			"low",
		]);
		expect(hiddenReasoning(view({ hideReasoning: [] }))).toEqual([]);
	});

	it("drops efforts the panel cannot hide and keeps the rest", () => {
		expect(
			hiddenReasoning(view({ hideReasoning: ["default", "max"] })),
		).toEqual(["max"]);
	});
});

describe("stale or hand-edited links", () => {
	it("fall back to the default view instead of failing", () => {
		const parsed = view({
			benchmark: "retired-bench",
			scale: "cubic",
			pareto: "yes",
			labels: 3,
			hideReasoning: "max",
			chart: "nowhere",
		});
		expect(parsed).toMatchObject({
			benchmark: "intelligence",
			scale: "log",
			pareto: false,
			labels: true,
			chart: undefined,
		});
		expect(hiddenReasoning(parsed)).toEqual(["none"]);
	});

	it("open Terminal-Bench 4.1 when they name the 4.0 it replaced", () => {
		expect(view({ benchmark: "terminalbench-4-0" }).benchmark).toBe(
			"terminalbench-4-1",
		);
	});

	it("open the default models when every model they name is retired", () => {
		expect(selectedFamilies(view({ families: ["retired-family"] }))).toEqual(
			selectedFamilies(view({})),
		);
	});

	it("keep the models that still exist", () => {
		expect(
			selectedFamilies(view({ families: ["retired-family", opus] })),
		).toEqual([opus]);
	});

	it("still show no models when the sender deselected them all", () => {
		expect(selectedFamilies(view({ families: [] }))).toEqual([]);
	});

	it("open the default plans when every plan they name is retired", () => {
		expect(selectedPlans(view({ plans: ["retired-plan"] }))).toEqual(
			selectedPlans(view({})),
		);
	});

	it("keep the plans that still exist", () => {
		expect(
			selectedPlans(view({ plans: ["retired-plan", "opencode-go"] })),
		).toEqual(["opencode-go"]);
	});

	it("still show no plans when the sender deselected them all", () => {
		expect(selectedPlans(view({ plans: [] }))).toEqual([]);
	});

	it("hide the default efforts when every effort they hide is unknown", () => {
		expect(
			hiddenReasoning(view({ hideReasoning: ["retired-effort"] })),
		).toEqual(["none"]);
	});
});

describe("labels", () => {
	it("shows the line labels unless the URL turns them off", () => {
		expect(view({}).labels).toBe(true);
		expect(view({ labels: false }).labels).toBe(false);
	});
});

describe("promos", () => {
	it("counts promotions unless the URL turns them off", () => {
		expect(view({}).promos).toBe(true);
		expect(view({ promos: false }).promos).toBe(false);
	});
});

describe("old shared links", () => {
	it("still load when they carry the removed usage profile", () => {
		expect(() => view({ profile: "heavy" })).not.toThrow();
		expect(view({ profile: "heavy" })).toEqual(view({}));
	});

	it("still load when they carry the removed code-only switch", () => {
		expect(() => view({ code: true })).not.toThrow();
		expect(view({ code: true })).toEqual(view({}));
	});
});

describe("isDefaultModelsView", () => {
	it("holds for the default view and its explicit equivalent", () => {
		const explicit = view({
			families: [...selectedFamilies(view({}))].reverse(),
			hideReasoning: ["none"],
		});
		expect(isDefaultModelsView(view({}))).toBe(true);
		expect(isDefaultModelsView(explicit)).toBe(true);
	});

	it("fails once a model or effort changes", () => {
		expect(isDefaultModelsView(view({ families: [opus] }))).toBe(false);
		expect(isDefaultModelsView(view({ hideReasoning: [] }))).toBe(false);
	});
});

describe("model groups", () => {
	it("splits covered families into frontier and notable", () => {
		expect(FRONTIER_FAMILIES).toContain(opus);
		expect(NOTABLE_FAMILIES).toContain(kimi);
		expect(FRONTIER_FAMILIES.every((f) => frontierTier(f) !== null)).toBe(true);
		expect(NOTABLE_FAMILIES.every((f) => frontierTier(f) === null)).toBe(true);
	});

	it("selects the whole group unless all of it is already selected", () => {
		expect(toggledGroup([kimi, opus], [opus, haiku])).toEqual([
			kimi,
			opus,
			haiku,
		]);
		expect(toggledGroup([kimi, opus, haiku], [opus, haiku])).toEqual([kimi]);
	});

	it("never counts an empty group as selected", () => {
		expect(allSelected([opus], [])).toBe(false);
	});
});

describe("familyMatches", () => {
	it("matches the model name, its lab, or a blank query, ignoring case", () => {
		expect(familyMatches(opus, "OPUS")).toBe(true);
		expect(familyMatches(opus, "claude opus")).toBe(true);
		expect(familyMatches(opus, "anthropic")).toBe(true);
		expect(familyMatches(opus, "  ")).toBe(true);
		expect(familyMatches(opus, "gemini")).toBe(false);
	});
});

describe("selecting a Muse Code plan", () => {
	const muse = [
		"muse-wonder",
		"muse-spark-1-3",
		"muse-ember",
		"muse-ember-1-1",
	] as FamilyId[];
	const everyday = "muse-code-everyday" as PlanId;

	it("turns on all four Muse models in the default model list", () => {
		const families = selectedFamilies(view({ plans: [everyday] }));
		expect(families).toEqual(expect.arrayContaining(muse));
		expect(isDefaultModelsView(view({ plans: [everyday] }))).toBe(true);
	});

	it("leaves Wonder and both Ember models off while no Muse plan is selected", () => {
		const families = selectedFamilies(view({}));
		expect(families).not.toContain("muse-wonder");
		expect(families).not.toContain("muse-ember");
		expect(families).not.toContain("muse-ember-1-1");
	});

	it("adds the Muse models to a hand-picked list when the plan is checked", () => {
		const picked = view({ plans: [], families: [opus, "muse-ember"] });
		expect(planToggled(picked, everyday)).toEqual({
			plans: [everyday],
			families: [
				opus,
				"muse-ember",
				"muse-wonder",
				"muse-spark-1-3",
				"muse-ember-1-1",
			],
		});
	});

	it("keeps a hand-picked list as it is when the plan is unchecked", () => {
		const picked = view({ plans: [everyday], families: [opus] });
		expect(planToggled(picked, everyday)).toEqual({ plans: [] });
	});

	it("doesn't add models for a plan outside the rule", () => {
		const picked = view({ plans: [], families: [opus] });
		expect(planToggled(picked, "opencode-go" as PlanId)).toEqual({
			plans: ["opencode-go"],
			families: [opus],
		});
	});
});

describe("pinned points in a link", () => {
	const fable = "claude-max-20x.claude-fable-5-2-high";
	const sol = "api.gpt-6-1-sol-xhigh";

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
