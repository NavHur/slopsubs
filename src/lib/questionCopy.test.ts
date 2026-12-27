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

describe("the words of the question", () => {
	it("name up to three models, then count the rest", () => {
		const four = FRONTIER_FAMILIES.slice(0, 4);
		const [first, second, third] = four.map(familyName);
		function named(count: number) {
			return modelsPhrase({ any: false, models: four.slice(0, count) });
		}
		expect(named(1)).toBe(first);
		expect(named(2)).toBe(`${first} and ${second}`);
		expect(named(3)).toBe(`${first}, ${second}, and ${third}`);
		expect(named(4)).toBe(`${first}, ${second} and 2 more models`);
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
