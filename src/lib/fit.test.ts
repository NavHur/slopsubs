import type * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";
import { frontier, plans } from "#/data";
import { REASONING_LEVELS } from "#/domain/enums";
import type { FamilyId } from "#/domain/model";
import { familyId } from "#/domain/test-ids";
import { COVERED_FAMILIES, familyName, NOTABLE_FAMILIES } from "./families";
import {
	defaultFamily,
	fitInputs,
	fitWorkload,
	modelToggle,
	MORE_FIT_FAMILIES,
	shareSet,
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
			models: [defaultFamily(COVERED_FAMILIES)],
			weights: {},
			unit: "apiUsd",
			amount: 250,
			effort: "high",
			budget: null,
			have: null,
		});
	});

	it("keeps the plan already paid for, as long as the site has it", () => {
		const [{ id }] = plans;
		expect(parseFit({ have: id }).have).toBe(id);
		expect(parseFit({ have: "a-plan-long-gone" }).have).toBeNull();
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

	it("drops an amount too large or too small for the page to draw", () => {
		for (const amount of [6e307, 1e9 + 1, 1e-300])
			expect(parseFit({ amount }).amount).toBe(250);
		expect(parseFit({ amount: 1e9 }).amount).toBe(1e9);
	});

	it("reads a fit param that isn't an object as unset", () => {
		expect(parseFit("max")).toEqual(parseFit(undefined));
	});
});

describe("the models of a fit param", () => {
	it("are counted once each, in order, when a link repeats one", () => {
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
});

describe("the model a fit param that names none means", () => {
	it("is Opus 5.6 while a plan covers it", () => {
		expect(defaultFamily([fable, opus])).toBe(opus);
	});

	it("is another flagship once the data drops Opus 5.6", () => {
		const covered = COVERED_FAMILIES.filter((family) => family !== opus);
		expect(frontier[defaultFamily(covered)]?.tier).toBe("Large");
	});
});

describe("the models a fit param can name", () => {
	it("opens a link to every model a plan covers, frontier or not", () => {
		expect(parseFit({ models: COVERED_FAMILIES }).models).toEqual(
			COVERED_FAMILIES,
		);
	});

	it("lists the notable models by name behind More models", () => {
		const names = NOTABLE_FAMILIES.map(familyName).toSorted((a, b) =>
			a.localeCompare(b, "en", { numeric: true }),
		);
		expect(MORE_FIT_FAMILIES.map(familyName)).toEqual(names);
	});

	it("keeps Any flagship to the largest frontier models", () => {
		const { models } = fitWorkload(parseFit({ any: true }));
		if (models.kind !== "any") throw new Error(models.kind);
		expect(models.families.length).toBeGreaterThan(0);
		for (const family of models.families)
			expect(frontier[family]?.tier).toBe("Large");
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

describe("the fit param's efforts and shares", () => {
	it.each(REASONING_LEVELS)("prices a week of tasks at %s effort", (effort) => {
		const inputs = parseFit({ unit: "tasks", effort });
		expect(fitWorkload(inputs).usage).toMatchObject({ effort });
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

it("sets one model's share, and clears it back to an equal part", () => {
	const weights = shareSet({ [opus]: 80 }, fable, 20);
	expect(weights).toEqual({ [opus]: 80, [fable]: 20 });
	expect(shareSet(weights, fable, null)).toEqual({ [opus]: 80 });
});
