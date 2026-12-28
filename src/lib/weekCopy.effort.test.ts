// What the page says of a week of tasks that a model has no cost for, or runs
// only one way.

import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import { fable, point, pro } from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { COVERED_FAMILIES, familyName } from "./families";
import type { FitSearch } from "./fit";
import { said } from "./headlineFixtures";

const opus = familyId("claude-opus-5-5");
const step = familyId("step-5");
const kimi = familyId("kimi-k2-7-code");
const glm = familyId("glm-5-4");

const points = [
	point(opus, 2),
	point(step, 3, "default"),
	point(kimi, 1, "default"),
	{ ...point(fable, 5), effort: "low" as const },
];

const withCost = new Set(points.map(({ family }) => family));

/** What is said of 50 tasks a week on any one of these models. */
function saidOf(among: FamilyId[], fit: FitSearch = {}) {
	const week = { unit: "tasks", amount: 50, among, ...fit } as const;
	return said(week, { plans: [pro], points });
}

describe("a week of a model with only one effort", () => {
	const alone = `${familyName(step)} has only one effort, so its tasks are priced at that.`;

	it("says its tasks aren't priced at the effort in the question", () => {
		expect(saidOf([step]).note).toContain(alone);
	});

	it("names only that model beside one priced at the effort", () => {
		expect(saidOf([step, opus]).note).toContain(alone);
		expect(saidOf([opus]).note).not.toContain("only one effort");
	});

	it("names each of them", () => {
		expect(saidOf([step, kimi]).note).toContain(
			`${familyName(step)} and ${familyName(kimi)} have only one effort each, so their tasks are priced at that.`,
		);
	});

	it("leaves it out of a week at API prices, which has no effort", () => {
		const { note } = saidOf([step], { unit: "apiUsd", amount: 250 });
		expect(note).not.toContain("effort");
	});
});

describe("a week that can't be priced", () => {
	it("doesn't suggest another effort for a model with no cost at all", () => {
		expect(saidOf([glm])).toMatchObject({
			title: "This week has no price.",
			note: `Intelligence Index has no cost for ${familyName(glm)}. Try another benchmark, or count your week in dollars.`,
			named: null,
		});
	});

	it("names every model without a price", () => {
		const shared = { among: undefined, models: [glm, fable, opus] };
		expect(saidOf([], shared).note).toBe(
			`Intelligence Index has no high-effort cost for ${familyName(glm)} and ${familyName(fable)}. Try another benchmark, or count your week in dollars.`,
		);
	});

	it("counts them when there are many", () => {
		const others = COVERED_FAMILIES.filter((f) => !withCost.has(f));
		const [first, second, ...rest] = others;
		expect(saidOf(others).note).toContain(
			`no cost for ${familyName(first)}, ${familyName(second)} and ${rest.length} more models.`,
		);
	});

	it("suggests another effort only when one would price the week", () => {
		expect(saidOf([fable]).note).toContain("Try another effort or benchmark");
		expect(saidOf([glm]).note).toContain("Try another benchmark");
	});

	it("says the effort in words", () => {
		const { note } = saidOf([opus], { effort: "xhigh" });
		expect(note).toContain("no x-high-effort cost");
		expect(saidOf([opus], { effort: "none" }).note).toContain(
			`no non-reasoning cost for ${familyName(opus)}`,
		);
	});
});

describe("a week that only some of the picked models have a cost for", () => {
	it("says that the others don't count", () => {
		const { title, note } = saidOf([opus, fable]);
		expect(title).toBe("pro holds your week for $20 a month.");
		expect(note).toContain(
			`Intelligence Index has no high-effort cost for ${familyName(fable)}, so only your other models count.`,
		);
	});

	it("says nothing of it when they all have one", () => {
		expect(saidOf([opus, step]).note).not.toContain("count");
	});
});
