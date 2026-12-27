import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import type { Recommendation } from "#/domain/recommend";
import {
	apiUsd,
	point,
	pro,
	recommend,
	tasks,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { familyName } from "./families";
import { fitInputs } from "./fit";
import { said } from "./weekCopyFixtures";

type Unpriced = Extract<Recommendation, { kind: "unpriced" }>;

const opus = familyId("claude-opus-5-5");
const step = familyId("step-5");
const kimi = familyId("kimi-k2-7-code");
const glm = familyId("glm-5-4");

const POINTS = [
	point(opus, 2),
	point(step, 3, "default"),
	point(kimi, 1, "default"),
];

/** The note on 50 tasks a week, each model priced by recommendPlans. */
function note(families: FamilyId[]) {
	const result = recommend([pro], tasks(50, families), POINTS);
	return said(result, fitInputs({ unit: "tasks", amount: 50 })).note;
}

describe("a week of a model with only one effort", () => {
	const alone = `${familyName(step)} has only one effort, so its tasks are priced at that.`;

	it("says its tasks aren't priced at the effort in the question", () => {
		expect(note([step])).toContain(alone);
	});

	it("names only that model beside one priced at the effort", () => {
		expect(note([step, opus])).toContain(alone);
		expect(note([opus])).not.toContain("only one effort");
	});

	it("names each of them", () => {
		expect(note([step, kimi])).toContain(
			`${familyName(step)} and ${familyName(kimi)} have only one effort each, so their tasks are priced at that.`,
		);
	});

	it("leaves it out of a week at API prices, which has no effort", () => {
		const result = recommend([pro], apiUsd(250, [step]), POINTS);
		expect(said(result, fitInputs(undefined)).note).not.toContain("effort");
	});
});

/** What is said of 50 tasks a week at low effort that have no price. */
function answer(over: Partial<Unpriced>) {
	const result: Unpriced = {
		kind: "unpriced",
		families: [],
		priced: [],
		workingEfforts: [],
		...over,
	};
	return said(result, fitInputs({ unit: "tasks", amount: 50, effort: "low" }));
}

describe("a week that can't be priced", () => {
	it("doesn't suggest another effort for a model with no cost at all", () => {
		expect(
			answer({ families: [{ family: kimi, lacks: "cost" }] }),
		).toMatchObject({
			name: "No price",
			label: null,
			sentence: `This week has no price, because Intelligence Index has no cost for ${familyName(kimi)}. Try another benchmark, or set the week at API prices.`,
		});
	});

	it("names every model without a price", () => {
		const families = [
			{ family: kimi, lacks: "cost" as const },
			{ family: glm, lacks: "effort" as const },
		];
		expect(answer({ families }).sentence).toBe(
			`This week has no price, because Intelligence Index has no low-effort cost for ${familyName(kimi)} and ${familyName(glm)}. Try another benchmark, or set the week at API prices.`,
		);
	});

	it("says so when that is because no plan runs a flagship", () => {
		expect(answer({ families: [] }).sentence).toBe(
			"This week has no price, because no plan here runs a flagship model. Pick the models you use instead.",
		);
	});

	it("suggests another effort only when one would price the week", () => {
		const families = [{ family: glm, lacks: "effort" as const }];
		expect(
			answer({ families, workingEfforts: ["minimal"] }).sentence,
		).toContain(
			"Try another effort or benchmark, or set the week at API prices.",
		);
		expect(answer({ families }).sentence).toContain(
			"Try another benchmark, or set the week at API prices.",
		);
	});
});
