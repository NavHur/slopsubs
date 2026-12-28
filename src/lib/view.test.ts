import { describe, expect, it } from "vite-plus/test";
import { familyId, planId } from "#/domain/test-ids";
import { familyMatches } from "./families";
import {
	allSelected,
	hiddenReasoning,
	isDefaultModelsView,
	planToggled,
	selectedFamilies,
	selectedPlans,
	toggledGroup,
	parseViewSearch,
	openChart,
	pinsPatch,
} from "./view";

const opus = familyId("claude-opus-5-6");
const haiku = familyId("claude-haiku-5-5");
const kimi = familyId("kimi-k3");
const view = parseViewSearch;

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
});

describe("stale or hand-edited selections", () => {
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
			families: selectedFamilies(view({})).toReversed(),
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
	].map((id) => familyId(id));
	const everyday = planId("muse-code-everyday");

	it("turns on all four Muse models in the default model list", () => {
		const families = selectedFamilies(view({ plans: [everyday] }));
		expect(families).toEqual(expect.arrayContaining(muse));
		expect(isDefaultModelsView(view({ plans: [everyday] }))).toBe(true);
	});

	it("leaves every Muse model off while no Muse plan is selected", () => {
		const families = selectedFamilies(view({}));
		expect(families).not.toContain("muse-wonder");
		expect(families).not.toContain("muse-spark-1-3");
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
		expect(planToggled(picked, planId("opencode-go"))).toEqual({
			plans: ["opencode-go"],
			families: [opus],
		});
	});
});

it("keeps a pin's chart open when the pin clears", () => {
	const linked = view({ pin: "ranked-cost.api.claude-fable-5-2-high" });
	const cleared = pinsPatch("ranked-cost", { pinned: null, held: null });
	expect(openChart({ ...linked, ...cleared })).toBe("ranked-cost");
});

it("reads a camera angle in whole degrees, and drops any other", () => {
	expect(view({ camera: "-70,24" }).camera).toBe("-70,24");
	expect(view({ camera: "1.5,2" }).camera).toBeUndefined();
	expect(view({ camera: "north" }).camera).toBeUndefined();
});
