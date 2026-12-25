import type * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";
import { frontier, plans } from "#/data";
import type { FamilyId } from "#/domain/model";
import { familyId } from "#/domain/test-ids";
import { familyName } from "./families";
import {
	effortLabel,
	fitInputs,
	fitWorkload,
	FRONTIER_FIT_FAMILIES,
	modelToggle,
	MORE_FIT_FAMILIES,
	unitChange,
} from "./fit";
import { parseViewSearch } from "./view";

const opus = familyId("claude-opus-5-6");
const fable = familyId("claude-fable-5-2");
function parseFit(fit: Schema.Json | undefined) {
	return fitInputs(parseViewSearch({ fit }).fit);
}

it("falls back to the default family for an empty draft ID", () => {
	expect(fitInputs({ models: [""] }).models).toEqual(
		fitInputs(undefined).models,
	);
});

describe("the fit param", () => {
	it("loads defaults for a link from before the section existed", () => {
		expect(
			fitInputs(parseViewSearch({ benchmark: "omniscience" }).fit),
		).toEqual({
			any: false,
			models: [opus],
			weights: {},
			unit: "apiUsd",
			amount: 250,
			effort: "high",
			budget: null,
		});
	});

	it("keeps the valid fields of a hand-edited link and drops the rest", () => {
		const inputs = parseFit({
			models: ["retired-model", fable],
			unit: "tokens",
			amount: -5,
			effort: "high",
			budget: 150,
		});
		expect(inputs).toMatchObject({
			models: [fable],
			unit: "apiUsd",
			amount: 250,
			budget: 150,
		});
	});

	it("counts a model repeated in a shared link once, in order", () => {
		const inputs = parseFit({ models: [fable, opus, fable] });
		expect(inputs.models).toEqual([fable, opus]);
		expect(fitWorkload(inputs).models).toEqual({
			kind: "chosen",
			weights: [
				{ family: fable, weight: 50 },
				{ family: opus, weight: 50 },
			],
		});
	});

	it("reads a fit param that isn't an object as unset", () => {
		expect(parseFit("max")).toEqual(parseFit(undefined));
	});
});

describe("the models a fit param can name", () => {
	it("opens a link to every model a plan covers, frontier or not", () => {
		const covered = [...new Set(plans.flatMap((p) => p.families))];
		expect(parseFit({ models: covered }).models).toEqual(covered);
	});

	it("lists frontier models in dataset order, then the rest by name", () => {
		const covered = new Set<string>(plans.flatMap((p) => p.families));
		const first = Object.keys(frontier).filter((key) => covered.has(key));
		const rest = [...covered]
			.filter((family) => !first.includes(family))
			.map((family) => familyName(familyId(family)))
			.toSorted((a, b) => a.localeCompare(b, "en", { numeric: true }));
		expect(FRONTIER_FIT_FAMILIES).toEqual(first);
		expect(MORE_FIT_FAMILIES.map(familyName)).toEqual(rest);
	});

	it("keeps Any flagship to the largest frontier models", () => {
		const { models } = fitWorkload(parseFit({ any: true }));
		if (models.kind !== "any") throw new Error(models.kind);
		expect(models.families).toContain(opus);
		expect(models.families.map((f) => frontier[f]?.tier)).toEqual(
			models.families.map(() => "Large"),
		);
	});
});

describe("the fit param's effort and weights", () => {
	it("turns tasks at an effort into a tasks workload", () => {
		const inputs = parseFit({ unit: "tasks", amount: 40, effort: "low" });
		expect(fitWorkload(inputs).usage).toEqual({
			unit: "tasks",
			tasksPerWeek: 40,
			effort: "low",
		});
	});

	it("keeps Persistent when loading a shared Astra task week", () => {
		const inputs = parseFit({
			models: ["gpt-6-3-astra"],
			unit: "tasks",
			amount: 10,
			effort: "persistent",
		});
		expect(fitWorkload(inputs)).toMatchObject({
			models: {
				kind: "chosen",
				weights: [{ family: "gpt-6-3-astra", weight: 100 }],
			},
			usage: { unit: "tasks", tasksPerWeek: 10, effort: "persistent" },
		});
	});

	it("reads effort none as reasoning off, and still drops an unknown effort", () => {
		expect(parseFit({ unit: "tasks", effort: "none" }).effort).toBe("none");
		expect(parseFit({ unit: "tasks", effort: "turbo" }).effort).toBe("high");
	});
});

describe("the fit param's effort labels and shares", () => {
	it("drops minimal effort, which the quiz can't price", () => {
		expect(parseFit({ unit: "tasks", effort: "minimal" }).effort).toBe("high");
	});

	it("labels reasoning off as the benchmarks do", () => {
		expect(effortLabel("none")).toBe("Non-reasoning");
		expect(effortLabel("xhigh")).toBe("X-high");
		expect(effortLabel("low")).toBe("Low");
	});

	it("gives each chosen model its percent, an equal part when unset", () => {
		const inputs = parseFit({
			models: [opus, fable],
			weights: { [fable]: 75 },
		});
		expect(fitWorkload(inputs).models).toEqual({
			kind: "chosen",
			weights: [
				{ family: opus, weight: 50 },
				{ family: fable, weight: 75 },
			],
		});
	});
});

function chosen(models: FamilyId[], weights = {}) {
	return {
		any: false,
		models,
		weights,
	};
}

describe("modelToggle", () => {
	it("adds and removes models but keeps the last one", () => {
		expect(modelToggle(chosen([opus]), fable)).toEqual({
			models: [opus, fable],
		});
		expect(modelToggle(chosen([opus, fable]), opus)).toEqual({
			models: [fable],
			weights: {},
		});
		expect(modelToggle(chosen([opus]), opus)).toBeNull();
	});

	it("drops a removed model's share", () => {
		expect(
			modelToggle(chosen([opus, fable], { [opus]: 80, [fable]: 20 }), fable),
		).toEqual({ models: [opus], weights: { [opus]: 80 } });
	});

	it("leaves Any flagship for the picked model alone", () => {
		expect(modelToggle({ ...chosen([opus]), any: true }, fable)).toEqual({
			any: false,
			models: [fable],
			weights: undefined,
		});
	});
});

describe("unitChange", () => {
	it("starts a new unit at its own default amount", () => {
		expect(unitChange("tasks")).toEqual({ unit: "tasks", amount: 50 });
	});
});
