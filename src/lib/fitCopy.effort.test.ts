import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { FamilyId } from "#/domain/model";
import { familyId } from "#/domain/test-ids";
import { fitInputs } from "./fit";
import { answersSummary } from "./fitCopy";

const opus = familyId("claude-opus-5-6");
const points = leaderboards.intelligence.models;

/** The summary of 50 tasks a week on `models`, asked at low effort. */
function lowEffortSummary(models: FamilyId[], benchmarkPoints = points) {
	const inputs = fitInputs({
		models,
		unit: "tasks",
		amount: 50,
		effort: "low",
	});
	return answersSummary(inputs, "Intelligence Index", benchmarkPoints);
}

describe("answersSummary's effort", () => {
	const step = familyId("step-5");

	it("is left out when no chosen model has a named effort", () => {
		expect(lowEffortSummary([step, familyId("mimo-v2-6-pro")])).toMatch(
			/ · 50 Intelligence Index tasks a week · no budget$/,
		);
	});

	it("is left out beside a model the benchmark lacks", () => {
		const withoutOpus = points.filter((p) => p.family !== opus);
		expect(lowEffortSummary([step, opus], withoutOpus)).toMatch(
			/ · 50 Intelligence Index tasks a week · no budget$/,
		);
	});

	it("stays when a chosen model is priced at it", () => {
		expect(lowEffortSummary([step, opus])).toContain(
			"tasks a week at low effort · ",
		);
	});
});
