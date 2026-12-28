import { describe, expect, it } from "vite-plus/test";
import { familyId } from "#/domain/test-ids";
import { fitInputs } from "./fit";
import { hiddenReasoning, openChart, parseViewSearch, pinsPatch } from "./view";

const opus = familyId("claude-opus-5-6");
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

	it("leave the models to the week when every one they name is retired", () => {
		expect(view({ families: ["retired-family"] })).toEqual(view({}));
	});

	it("keep the models that still exist", () => {
		const { fit } = view({ families: ["retired-family", opus] });
		expect(fitInputs(fit).models).toEqual([opus]);
	});

	it("still show no models when the sender dropped them all", () => {
		expect(fitInputs(view({ families: [] }).fit).models).toEqual([]);
	});
});

describe("stale or hand-edited selections", () => {
	it("leave the plans to the week when every one they name is retired", () => {
		expect(view({ plans: ["retired-plan"] })).toEqual(view({}));
	});

	it("keep the plans that still exist", () => {
		expect(view({ plans: ["retired-plan", "opencode-go"] }).plans).toEqual([
			"opencode-go",
		]);
	});

	it("still show no plans when the sender dropped them all", () => {
		expect(view({ plans: [] }).plans).toEqual([]);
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
