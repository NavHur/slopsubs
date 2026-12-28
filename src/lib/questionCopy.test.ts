import { describe, expect, it } from "vite-plus/test";
import { familyId } from "#/domain/test-ids";
import { FRONTIER_FAMILIES, familyName } from "./families";
import {
	budgetPhrase,
	effortLabel,
	effortPhrase,
	lackedModels,
	modelsPhrase,
	unitPhrase,
} from "./questionCopy";

const opus = familyId("claude-opus-5-6");
const fable = familyId("claude-fable-5-2");
const sonnet = familyId("claude-sonnet-5-6");

describe("the words of the question", () => {
	it("name up to three models, then count the rest", () => {
		const four = FRONTIER_FAMILIES.slice(0, 4);
		const [first, second, third] = four.map(familyName);
		const named = [1, 2, 3, 4].map((n) => modelsPhrase(four.slice(0, n)));
		expect(named).toEqual([
			first,
			`${first} and ${second}`,
			`${first}, ${second}, and ${third}`,
			`${first}, ${second} and 2 more models`,
		]);
	});

	it("say what the week is measured in", () => {
		expect(unitPhrase("apiUsd")).toBe("at API prices");
		expect(unitPhrase("intelligence")).toBe("Intelligence Index tasks");
	});

	it("spell out an effort, and none as reasoning off", () => {
		expect(effortPhrase("low")).toBe("at low effort");
		expect(effortPhrase("xhigh")).toBe("at x-high effort");
		expect(effortPhrase("none")).toBe("with reasoning off");
		expect(effortLabel("xhigh")).toBe("X-high");
	});

	it("keep the cents of a link's own budget", () => {
		expect(budgetPhrase(null)).toBe("Any price");
		expect(budgetPhrase(50)).toBe("Up to $50 a month");
		expect(budgetPhrase(199.5)).toBe("Up to $199.50 a month");
		expect(budgetPhrase(19.999)).toBe("Up to $19.999 a month");
	});
});

describe("the models that a plan lacks", () => {
	const lone = { models: [fable], split: false };
	const several = { models: [opus, fable, sonnet], split: false };
	const priced = several.models.map((family) => ({
		family,
		effort: "high" as const,
	}));

	it("are the one that the week runs on, or that a shared week needs", () => {
		const gap = { family: fable, gap: "model" } as const;
		const name = familyName(fable);
		expect(lackedModels(gap, { priced: [] }, lone)).toBe(name);
		const shared = { ...several, split: true };
		expect(lackedModels(gap, { priced }, shared)).toBe(name);
	});

	it("are all of them when any one would do", () => {
		const gap = { family: opus, gap: "model" } as const;
		const said = "any of your models";
		expect(lackedModels(gap, { priced: [] }, several)).toBe(said);
		expect(lackedModels(gap, { priced }, several)).toBe(said);
	});

	it("are the ones with a cost when the others have none", () => {
		const gap = { family: opus, gap: "effort" } as const;
		const two = priced.slice(0, 2);
		expect(lackedModels(gap, { priced: two }, several)).toBe(
			`${familyName(opus)} or ${familyName(fable)} at this effort`,
		);
	});
});
