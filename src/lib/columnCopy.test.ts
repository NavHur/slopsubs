import { describe, expect, it } from "vite-plus/test";
import { TEST_PROMO } from "#/components/promoFixture";
import type { FamilyId, Plan } from "#/domain/model";
import {
	fable,
	max,
	opus,
	plan,
	pro,
	reported,
	small,
	sonnet,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { planValue } from "#/domain/value";
import { columnFacts, columnVerdict, modelToAdd, rateLine } from "./columnCopy";
import { familyName } from "./families";
import type { FitSearch } from "./fit";
import { said } from "./headlineFixtures";
import { requireValue } from "./requireValue";

/** What a plan's column says of a week of Opus, unless it names others: its
 * verdict, then its facts. */
function columnOf(one: Plan, fit: FitSearch) {
	const { columns, result, inputs } = said(fit, { plans: [one] });
	const facts = columnFacts(columns[0], planValue(one, []), inputs);
	return {
		verdict: columnVerdict(columns[0], result, inputs),
		facts: facts.map(({ before, figure, after }) => before + figure + after),
	};
}

/** What work costs on a plan that is used in full. */
function rateOf(one: Plan, fit: FitSearch) {
	const { columns, inputs } = said(fit, { plans: [one] });
	const [column] = columns;
	const verdict = column.kind === "sized" ? column.verdict : null;
	return rateLine(requireValue(verdict, "a sized plan"), inputs);
}

/** A plan with these caps, on every one of their models. */
function holding(caps: [FamilyId, number][], overrides: Partial<Plan> = {}) {
	return plan("holding", {
		families: caps.map(([family]) => family),
		reportedCap: reported(Object.fromEntries(caps)),
		...overrides,
	});
}

describe("a column's verdict", () => {
	it("is what the week leaves, or the day the plan runs out", () => {
		expect(columnOf(pro, { amount: 200 }).verdict).toBe("About 33% to spare");
		expect(columnOf(pro, { amount: 1000 }).verdict).toBe(
			"Runs out around Wednesday",
		);
	});

	it("says what keeps a plan from being weighed", () => {
		expect(columnOf(pro, { among: [fable] }).verdict).toBe(
			`Doesn't run ${familyName(fable)}`,
		);
		expect(columnOf(plan("unsized", {}), {}).verdict).toBe(
			"Nobody knows how much it holds",
		);
	});

	it("says which of a plan's models has no cost to weigh it by", () => {
		const other = familyId("unpriced");
		const own = plan("own", { families: [other] });
		const week = { among: [opus, other], amount: 10 };
		const { verdict, facts } = columnOf(own, { ...week, unit: "tasks" });
		expect(verdict).toBe(`${familyName(other)} has no cost on this benchmark`);
		expect(facts).toEqual([]);
	});

	it("is left to the headline when the week has no price", () => {
		expect(columnOf(pro, { among: [] }).verdict).toBeNull();
	});
});

describe("the work a column says its plan holds", () => {
	it("is one line for the models it holds as much of", () => {
		const { facts } = columnOf(pro, { among: [opus, sonnet] });
		expect(facts[0]).toBe(
			`Holds about $300 of ${familyName(opus)} or ${familyName(sonnet)} a week`,
		);
	});

	it("is a line for each size, the largest first", () => {
		const two = holding([
			[fable, 600],
			[opus, 1500],
		]);
		const { facts } = columnOf(two, { among: [fable, opus] });
		expect(facts.slice(0, 2)).toEqual([
			`Holds about $1,500 of ${familyName(opus)} a week`,
			`or about $600 of ${familyName(fable)}`,
		]);
	});

	it("counts the models that a line has no room for", () => {
		const families = ["a", "b", "c", "d", "e"].map((id) => familyId(id));
		const alike = holding(families.map((family) => [family, 100]));
		expect(columnOf(alike, { among: families }).facts[0]).toBe(
			"Holds about $100 of 5 of your models a week",
		);
		const unlike = holding(families.map((family, i) => [family, 100 + i]));
		const { facts } = columnOf(unlike, { among: families });
		expect(facts.slice(0, 4)).toEqual([
			"Holds about $104 of e a week",
			"or about $103 of d",
			"or about $102 of c",
			"or less of 2 others",
		]);
	});

	it("leaves out a model that the plan doesn't run", () => {
		const { facts } = columnOf(pro, { among: [opus, fable] });
		expect(facts[0]).toBe(`Holds about $300 of ${familyName(opus)} a week`);
	});

	it("still stands when the week has no price", () => {
		const { facts } = columnOf(pro, { unit: "tasks", effort: "none" });
		expect(facts).toEqual([`Holds about $300 of ${familyName(opus)} a week`]);
	});
});

it("names a promotion behind a size in a week with no price", () => {
	const promoted = { ...pro, promotionByFamily: { [opus]: TEST_PROMO } };
	const { facts } = columnOf(promoted, { unit: "tasks", effort: "none" });
	expect(facts.at(-1)).toBe("2× the usual size until Jan 3");
});

it("keeps apart two offers that multiply usage alike", () => {
	const later = { ...TEST_PROMO, endsOn: "2027-01-10" };
	const promotionByFamily = { [opus]: TEST_PROMO, [sonnet]: later };
	const two = { ...pro, promotionByFamily };
	const { facts } = columnOf(two, { among: [opus, sonnet] });
	expect(facts.slice(-2)).toEqual([
		`2× the usual size on ${familyName(opus)} until Jan 3`,
		`2× the usual size on ${familyName(sonnet)} until Jan 10`,
	]);
});

describe("the work a column holds of a week counted otherwise", () => {
	it("is in tasks, and says which model they ran on", () => {
		// Opus costs $2 a task, Fable $5: max holds more tasks of Opus.
		const week = { unit: "tasks", amount: 10 } as const;
		expect(columnOf(small, week).facts[0]).toBe("Holds about 3 tasks a week");
		expect(columnOf(max, { ...week, among: [opus, fable] }).facts[0]).toBe(
			`Holds about 762 tasks a week on ${familyName(opus)}`,
		);
	});

	it("is of the mix when models share the week", () => {
		const shared = { among: undefined, models: [opus, sonnet] };
		expect(columnOf(pro, shared).facts[0]).toBe(
			"Holds about $300 of this mix a week",
		);
	});
});

describe("what work costs on a plan used in full", () => {
	it("is for each $100 of work, whatever the size of the week", () => {
		// Pro holds $300 a week, which is $1,300 a month, for $20.
		const rate = "About $1.54 for each $100 of work if you fill it.";
		expect(rateOf(pro, { amount: 200 })).toBe(rate);
		expect(rateOf(pro, { amount: 50 })).toBe(rate);
	});

	it("is for each task when the week is counted in them", () => {
		// The small plan holds 3 tasks a week, which is 13 a month, for $10.
		expect(rateOf(small, { unit: "tasks", amount: 2.5 })).toBe(
			"About $0.77 for each task if you fill it.",
		);
	});
});

describe("a column's other facts", () => {
	const published = {
		url: "https://example.com/prices",
		basis: "The pricing page",
		apiUsdPerMonthByFamily: { [opus]: 1300 },
	};

	it("give a published size without an about", () => {
		const sure = plan("sure", { publishedAllowance: published });
		const { verdict, facts } = columnOf(sure, { amount: 200 });
		expect([verdict, ...facts]).toEqual([
			"33% to spare",
			`Holds $300 of ${familyName(opus)} a week`,
		]);
		expect(rateOf(sure, { amount: 200 })).toBe(
			"$1.54 for each $100 of work if you fill it.",
		);
	});

	it("say until when a promotion makes the plan larger", () => {
		const promoted = {
			...pro,
			promotionByFamily: {
				[opus]: {
					summary: "Double usage",
					endsOn: "2027-01-03",
					url: "https://example.com/promo",
					usageFactor: 2,
				},
			},
		};
		const line = "2× the usual size until Jan 3";
		expect(columnOf(promoted, {}).facts).toContain(line);
		expect(columnOf(promoted, { among: [sonnet] }).facts).not.toContain(line);
	});

	it("name what a plan runs instead of the week's models", () => {
		expect(columnOf(pro, { among: [fable] }).facts).toEqual([
			`Runs ${familyName(opus)} and ${familyName(sonnet)}`,
		]);
	});
});

/** What a plan offers to add to a week of Sonnet, unless it names others. */
function toAdd(one: Plan, fit: FitSearch = {}) {
	const week = { among: [sonnet], ...fit };
	const { columns, inputs } = said(week, { plans: [one] });
	return modelToAdd(columns[0], planValue(one, []), inputs);
}

describe("the model that a plan offers to add", () => {
	it("is the first of its own that it has a size for", () => {
		const half = plan("half", {
			families: [fable, opus],
			reportedCap: reported({ [opus]: 300 }),
		});
		expect(toAdd(half)).toBe(opus);
		expect(toAdd(plan("unsized", { families: [fable, opus] }))).toBe(fable);
	});

	it("is one it has a size for when the picked one has none", () => {
		const half = plan("half", {
			families: [sonnet, opus],
			reportedCap: reported({ [opus]: 300 }),
		});
		expect(toAdd(half)).toBe(opus);
	});

	it("is none while it runs one of the week's", () => {
		expect(toAdd(pro)).toBeNull();
		expect(toAdd(pro, { among: [fable, sonnet] })).toBeNull();
	});

	it("is none when the models share the week, which another wouldn't help", () => {
		const shared = { among: undefined, models: [opus, fable] };
		expect(columnOf(pro, shared).verdict).toContain("Doesn't run");
		expect(toAdd(pro, shared)).toBeNull();
	});
});
