import { describe, expect, it } from "vite-plus/test";
import { familyId } from "#/domain/test-ids";
import { FRONTIER_FAMILIES, familyName } from "./families";
import {
	budgetPhrase,
	effortPhrase,
	modelsPhrase,
	unitPhrase,
} from "./questionCopy";

const opus = familyId("claude-opus-5-6");
const fable = familyId("claude-fable-5-2");
const astra = familyId("gpt-6-3-astra");

describe("the words of the question", () => {
	it("name up to three models, then count the rest", () => {
		const chosen = { any: false };
		expect(modelsPhrase({ ...chosen, models: [opus] })).toBe("Opus 5.6");
		expect(modelsPhrase({ ...chosen, models: [opus, fable] })).toBe(
			"Opus 5.6 and Fable 5.2",
		);
		expect(modelsPhrase({ ...chosen, models: [opus, fable, astra] })).toBe(
			"Opus 5.6, Fable 5.2, and GPT-6.3 Astra",
		);
		const four = FRONTIER_FAMILIES.slice(0, 4);
		const [first, second] = four.map(familyName);
		expect(modelsPhrase({ ...chosen, models: four })).toBe(
			`${first}, ${second} and 2 more models`,
		);
	});

	it("say any flagship over the models picked before it", () => {
		expect(modelsPhrase({ any: true, models: [opus] })).toBe(
			"any flagship model",
		);
	});

	it("say what the week is measured in", () => {
		expect(unitPhrase("apiUsd")).toBe("at API prices");
		expect(unitPhrase("intelligence")).toBe("Intelligence Index tasks");
	});

	it("spell out an effort, and none as reasoning off", () => {
		expect(effortPhrase("low")).toBe("at low effort");
		expect(effortPhrase("xhigh")).toBe("at x-high effort");
		expect(effortPhrase("none")).toBe("with reasoning off");
	});

	it("keep the cents of a link's own budget", () => {
		expect(budgetPhrase(null)).toBe("on any budget");
		expect(budgetPhrase(50)).toBe("for up to $50 a month");
		expect(budgetPhrase(199.5)).toBe("for up to $199.50 a month");
		expect(budgetPhrase(19.999)).toBe("for up to $19.999 a month");
	});
});
