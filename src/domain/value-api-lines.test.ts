import { describe, expect, it } from "vite-plus/test";
import type { FamilyId, Plan, PlanId } from "./model";
import { familyId, planId } from "./test-ids";
import { valueLines } from "./value";
import {
	valuePoints,
	opus,
	plan,
	benchmark,
	sample,
} from "./value-test-fixtures";

const fable = familyId("claude-fable-5-2");

const otherPlan = planId("other-plan");

const apiBenchmarks = [
	benchmark("low", 2),
	benchmark("max", 8),
	{ ...benchmark("max", 8), family: fable, id: "fable-max" },
];
const measured = [sample(0, 10, 120)];

// A plan whose published allowance covers only the families named.
function publishedPlan(id: PlanId, families: FamilyId[], covered: FamilyId[]) {
	return {
		...plan,
		id,
		families,
		publishedAllowance: {
			apiUsdPerMonthByFamily: Object.fromEntries(covered.map((f) => [f, 15])),
			url: "https://example.com/limits",
			basis: "monthly usage by model",
		},
	};
}

function apiFamilies(
	input: Partial<Parameters<typeof valueLines>[0]> = {},
): FamilyId[] {
	const lines = valueLines({
		benchmarks: apiBenchmarks,
		families: [opus, fable],
		plans: [plan],
		samples: measured,
		showApi: true,
		hiddenEfforts: [],
		...input,
	});
	return lines
		.filter((line) => line.pricing.kind === "api")
		.map((line) => line.family);
}

describe("valueLines API lines", () => {
	it("draws API lines only for the families a checked plan covers", () => {
		expect(apiFamilies()).toEqual([opus]);
	});

	it("covers the families of every checked plan", () => {
		const fablePlan = publishedPlan(otherPlan, [fable], [fable]);
		expect(apiFamilies({ plans: [plan, fablePlan] })).toEqual([opus, fable]);
	});

	it("keeps a family the model list has unticked off the chart", () => {
		expect(apiFamilies({ families: [fable] })).toEqual([]);
	});
});

describe("valueLines API line coverage", () => {
	it("draws no API line for a family the plan lists but has no cap for", () => {
		const partial = publishedPlan(otherPlan, [opus, fable], [opus]);
		expect(apiFamilies({ plans: [partial], samples: [] })).toEqual([opus]);
	});

	it("draws no API line when every effort the plan serves is hidden", () => {
		const lowOnly: Plan = { ...plan, maxEffortByFamily: { [opus]: "low" } };
		expect(apiFamilies({ plans: [lowOnly], hiddenEfforts: ["low"] })).toEqual(
			[],
		);
	});

	it("shows the API's efforts above the plan's cap", () => {
		const capped: Plan = { ...plan, maxEffortByFamily: { [opus]: "low" } };
		const points = valuePoints({
			benchmarks: apiBenchmarks,
			families: [opus],
			plans: [capped],
			samples: measured,
			showApi: true,
			hiddenEfforts: [],
		});
		expect(
			points
				.filter((p) => p.pricing.kind === "api")
				.map((p) => p.benchmark.effort),
		).toEqual(["low", "max"]);
	});

	it("draws no API lines when no plan is checked", () => {
		expect(apiFamilies({ plans: [] })).toEqual([]);
	});

	it("draws no API lines when the pay-per-token view is off", () => {
		expect(apiFamilies({ showApi: false })).toEqual([]);
	});
});
