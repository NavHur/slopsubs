import { describe, expect, it } from "vite-plus/test";
import type { Recommendation } from "#/domain/recommend";
import { familyId } from "#/domain/test-ids";
import { fitInputs } from "./fit";
import { answersSummary, unpricedLine } from "./fitCopy";

type Unpriced = Extract<Recommendation, { kind: "unpriced" }>;

const opus = familyId("claude-opus-5-6");
const step = familyId("step-5");
const kimi = familyId("kimi-k2-7-code");
const glm = familyId("glm-5-4");
const BENCHMARK = "Intelligence Index";
const inputs = fitInputs({ unit: "tasks", amount: 50, effort: "low" });

function unpriced(over: Partial<Unpriced>): Unpriced {
	return {
		kind: "unpriced",
		families: [],
		priced: [],
		workingEfforts: [],
		...over,
	};
}

describe("answersSummary's effort", () => {
	it("is left out when every model was priced at its only effort", () => {
		const result = unpriced({ priced: [{ family: step, effort: "default" }] });
		expect(answersSummary(inputs, BENCHMARK, result)).toMatch(
			/ · 50 Intelligence Index tasks a week · no budget$/,
		);
	});

	it.each([
		[
			"priced at it",
			unpriced({
				priced: [
					{ family: step, effort: "default" },
					{ family: opus, effort: "low" },
				],
			}),
		],
		[
			"unpriced only because of it",
			unpriced({ families: [{ family: opus, lacks: "effort" }] }),
		],
	])("stays when a model is %s", (_, result) => {
		expect(answersSummary(inputs, BENCHMARK, result)).toContain(
			"tasks a week at low effort · ",
		);
	});
});

describe("unpricedLine", () => {
	it("doesn't suggest another effort for a model with no cost at all", () => {
		const result = unpriced({ families: [{ family: kimi, lacks: "cost" }] });
		expect(unpricedLine(result, inputs, BENCHMARK)).toBe(
			"Intelligence Index has no cost for Kimi K2.7 Code, so a week of its tasks can't be priced. Try another benchmark, or enter API dollars.",
		);
	});

	it("names every model without a price", () => {
		const result = unpriced({
			families: [
				{ family: kimi, lacks: "cost" },
				{ family: glm, lacks: "effort" },
			],
		});
		expect(unpricedLine(result, inputs, BENCHMARK)).toBe(
			"Intelligence Index has no low-effort cost for Kimi K2.7 Code, GLM-5.4, so a week of its tasks can't be priced. Try another benchmark, or enter API dollars.",
		);
	});

	it("suggests another effort only when the quiz offers one that works", () => {
		const families = [{ family: glm, lacks: "effort" as const }];
		const offered = unpriced({ families, workingEfforts: ["max"] });
		expect(unpricedLine(offered, inputs, BENCHMARK)).toContain(
			"Try another effort or benchmark, or enter API dollars.",
		);
		const notOffered = unpriced({ families, workingEfforts: ["minimal"] });
		expect(unpricedLine(notOffered, inputs, BENCHMARK)).toContain(
			"Try another benchmark, or enter API dollars.",
		);
	});
});
