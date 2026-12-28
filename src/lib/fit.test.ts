import type * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";
import { frontier, leaderboards, plans } from "#/data";
import { REASONING_LEVELS } from "#/domain/enums";
import { familyId } from "#/domain/test-ids";
import {
	COVERED_FAMILIES,
	familyName,
	goesBy,
	NOTABLE_FAMILIES,
} from "./families";
import {
	ANY_FAMILIES,
	defaultFamily,
	fitInputs,
	type FitSearch,
	fitWorkload,
	modelsFound,
	modelsPatch,
	modelToggled,
	MORE_FIT_FAMILIES,
	sharedPatch,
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
	it("loads defaults for what a link leaves out", () => {
		expect(parseFit({})).toEqual({
			models: [defaultFamily(COVERED_FAMILIES)],
			split: false,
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

	it("share the week in a link from before any of several could run it", () => {
		expect(parseFit({ models: [fable, opus] }).split).toBe(true);
	});

	it("each may run the whole week when a link says among them", () => {
		const inputs = parseFit({ among: [fable, opus], models: [fable] });
		expect(inputs).toMatchObject({ models: [fable, opus], split: false });
		expect(fitWorkload(inputs).models).toEqual({
			kind: "any",
			families: [fable, opus],
		});
	});

	it("can be none, which leaves the week unpriced", () => {
		const inputs = parseFit({ among: [] });
		expect(inputs.models).toEqual([]);
		expect(fitWorkload(inputs).models).toEqual({ kind: "any", families: [] });
	});

	it("are the default when a link names only models the site hasn't", () => {
		expect(parseFit({ among: ["retired-model"] })).toEqual(parseFit({}));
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
		const { models } = parseFit({ any: true });
		expect(models.length).toBeGreaterThan(0);
		for (const family of models) expect(frontier[family]?.tier).toBe("Large");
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

/** The week's models once a press has patched the address that says `fit`. */
function pressed(
	fit: FitSearch,
	patch: (inputs: ReturnType<typeof fitInputs>) => Partial<FitSearch>,
) {
	const { models, split, weights } = fitInputs({
		...fit,
		...patch(fitInputs(fit)),
	});
	return { models, split, weights };
}

describe("a press on a model", () => {
	it("adds it to the week, or takes it out", () => {
		const one = { among: [opus] };
		const both = pressed(one, (inputs) => modelToggled(inputs, fable));
		expect(both).toMatchObject({ split: false });
		expect(new Set(both.models)).toEqual(new Set([opus, fable]));
		const left = { among: both.models };
		expect(
			pressed(left, (inputs) => modelToggled(inputs, opus)).models,
		).toEqual([fable]);
	});

	it("can take out the last one", () => {
		const none = pressed({ among: [opus] }, (inputs) =>
			modelToggled(inputs, opus),
		);
		expect(none.models).toEqual([]);
	});

	it("starts from the flagships that the page opens on", () => {
		const [first, ...others] = ANY_FAMILIES;
		const rest = pressed({ any: true }, (inputs) =>
			modelToggled(inputs, first),
		);
		expect(rest.models).toHaveLength(others.length);
		expect(new Set(rest.models)).toEqual(new Set(others));
	});

	it("keeps the week shared, without a dropped model's part", () => {
		const third = familyId("claude-sonnet-5-6");
		const shared = {
			models: [opus, fable, third],
			weights: { [opus]: 80, [fable]: 20 },
		};
		expect(pressed(shared, (inputs) => modelToggled(inputs, fable))).toEqual({
			models: [opus, third],
			split: true,
			weights: { [opus]: 80 },
		});
	});

	it("ends the sharing when one model is left", () => {
		const shared = { models: [opus, fable], weights: { [opus]: 80 } };
		expect(pressed(shared, (inputs) => modelToggled(inputs, fable))).toEqual({
			models: [opus],
			split: false,
			weights: {},
		});
	});
});

it("writes the flagships so that a link follows them", () => {
	const reversed = ANY_FAMILIES.toReversed();
	expect(modelsPatch(reversed)).toMatchObject({ any: true, among: undefined });
	const some = modelsPatch(ANY_FAMILIES.slice(1));
	expect(some.any).toBeUndefined();
	expect(some.among).toHaveLength(ANY_FAMILIES.length - 1);
});

it("has the picked models share the week, and stop sharing it", () => {
	const picked = { among: [fable, opus] };
	const shared = pressed(picked, ({ models }) => sharedPatch(models));
	expect(shared).toMatchObject({ models: [fable, opus], split: true });
	const { models } = shared;
	const parts = { models, weights: { [opus]: 80 } };
	const apart = pressed(parts, (inputs) => modelsPatch(inputs.models));
	expect(apart).toMatchObject({ split: false, weights: {} });
	expect(new Set(apart.models)).toEqual(new Set(models));
});

describe("finding a model by some words", () => {
	it("takes its name in any case, spacing and order", () => {
		for (const family of MORE_FIT_FAMILIES) {
			const words = familyName(family).split(" ");
			expect(modelsFound(words.join(" ").toUpperCase())).toContain(family);
			expect(modelsFound(words.toReversed().join("  "))).toContain(family);
			expect(modelsFound(words.join(""))).toContain(family);
		}
	});

	const covered = leaderboards.intelligence.models.flatMap((record) => {
		const family = familyId(record.family);
		return COVERED_FAMILIES.includes(family) ? [{ ...record, family }] : [];
	});

	it("takes its lab's name, or the part that the page leaves out", () => {
		const claude = covered.filter(({ name }) => name.startsWith("Claude "));
		const missed = [
			...covered.filter(({ family, labName }) => !goesBy(family, labName)),
			...claude.filter(({ family }) => !goesBy(family, "claude")),
		];
		expect(missed).toEqual([]);
		expect(goesBy(familyId("no-such-model"), "such model")).toBe(true);
		expect(goesBy(familyId("no-such-model"), "Anthropic")).toBe(false);
	});

	it("doesn't run a word from the lab's name into the model's", () => {
		const across = covered.filter(({ family, labName, name }) => {
			const word = labName.slice(-3) + name.slice(0, 3);
			const either = `${labName}|${name}`.toLowerCase();
			const isNew = !either.includes(word.toLowerCase());
			return isNew && /^\w+$/.test(word) && goesBy(family, word);
		});
		expect(across).toEqual([]);
	});

	it("lists the older ones for no words, and none for others", () => {
		expect(modelsFound("")).toEqual(MORE_FIT_FAMILIES);
		expect(modelsFound("  ")).toEqual(MORE_FIT_FAMILIES);
		expect(modelsFound("no such model")).toEqual([]);
	});
});

it("sets one model's share, and clears it back to an equal part", () => {
	const weights = shareSet({ [opus]: 80 }, fable, 20);
	expect(weights).toEqual({ [opus]: 80, [fable]: 20 });
	expect(shareSet(weights, fable, null)).toEqual({ [opus]: 80 });
});
