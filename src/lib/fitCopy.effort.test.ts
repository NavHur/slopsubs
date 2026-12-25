import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import type { Recommendation } from "#/domain/recommend";
import { point, pro, recommend, tasks } from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { fitInputs, type QuizEffort } from "./fit";
import { answersSummary, unpricedLine } from "./fitCopy";

type Unpriced = Extract<Recommendation, { kind: "unpriced" }>;

const opus = familyId("claude-opus-5-5");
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

/** The summary of a 50-task week, priced by recommendPlans. */
function taskWeekSummary(families: FamilyId[], effort: QuizEffort) {
	const points = [point(opus, 2), point(step, 3, "default")];
	const result = recommend([pro], tasks(50, families, effort), points);
	const week = fitInputs({ unit: "tasks", amount: 50, effort });
	return answersSummary(week, BENCHMARK, result);
}

describe("answersSummary's effort", () => {
	it("is left out when every model was priced at its only effort", () => {
		expect(taskWeekSummary([step], "low")).toMatch(
			/ · 50 Intelligence Index tasks a week · no budget$/,
		);
	});

	it.each([
		["priced at it", "high"],
		["unpriced only because of it", "low"],
	] as const)("stays when a model is %s", (_, effort) => {
		expect(taskWeekSummary([step, opus], effort)).toContain(
			`tasks a week at ${effort} effort · `,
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
