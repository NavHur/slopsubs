import { describe, expect, it } from "vite-plus/test";
import type { Plan } from "./model";
import { familyId } from "./test-ids";
import { valueLines } from "./value";
import {
	valuePoints,
	opus,
	maxPlan,
	plan,
	sample,
	benchmark,
} from "./value-test-fixtures";

const benchmarks = [benchmark("max", 8), benchmark("low", 2)];

describe("valueLines", () => {
	it("draws the API line, then the plan line at cost over the value multiple", () => {
		const lines = valueLines({
			benchmarks,
			families: [opus],
			plans: [plan],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: [],
		});
		const multiple = (1200 * 52) / 12 / 200;
		expect(
			lines.map((line) => ({
				key: line.key,
				family: line.family,
				pricing: line.pricing.kind,
				points: line.points.map((p) => [
					p.lineKey,
					p.benchmark.effort,
					p.costPerTaskUsd,
				]),
			})),
		).toEqual([
			{
				key: `${opus}@api`,
				family: opus,
				pricing: "api",
				points: [
					[`${opus}@api`, "low", 2],
					[`${opus}@api`, "max", 8],
				],
			},
			{
				key: `${opus}@${maxPlan}`,
				family: opus,
				pricing: "plan",
				points: [
					[`${opus}@${maxPlan}`, "low", 2 / multiple],
					[`${opus}@${maxPlan}`, "max", 8 / multiple],
				],
			},
		]);
	});
});

describe("valueLines hidden efforts", () => {
	it("leaves out hidden reasoning efforts", () => {
		const points = valuePoints({
			benchmarks: [benchmark("none", 1), ...benchmarks],
			families: [opus],
			plans: [plan],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: ["none", "max"],
		});
		expect(points.map((p) => p.benchmark.effort)).toEqual(["low", "low"]);
	});
});

describe("valueLines effort order", () => {
	it("plots the non-reasoning variant first when shown", () => {
		const points = valuePoints({
			benchmarks: [...benchmarks, benchmark("none", 1)],
			families: [opus],
			plans: [plan],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: [],
		});
		expect(
			points
				.filter((p) => p.pricing.kind === "api")
				.map((p) => p.benchmark.effort),
		).toEqual(["none", "low", "max"]);
	});
});

describe("valueLines costs", () => {
	it("draws no point for a task that costs $0, which is no price", () => {
		const points = valuePoints({
			benchmarks: [
				...benchmarks,
				{ ...benchmark("none", 1), costPerTaskUsd: 0 },
			],
			families: [opus],
			plans: [plan],
			samples: [sample(0, 10, 120)],
			showApi: false,
			hiddenEfforts: [],
		});
		expect(points.map((p) => p.benchmark.effort)).toEqual(["low", "max"]);
	});
});

describe("valueLines unmeasured plans", () => {
	it("omits plans that have not been measured", () => {
		const lines = valueLines({
			benchmarks,
			families: [opus],
			plans: [plan],
			samples: [],
			showApi: false,
			hiddenEfforts: [],
		});
		expect(lines).toEqual([]);
	});
});

describe("valueLines plan limits", () => {
	it("plots only the efforts a plan serves", () => {
		const lines = valueLines({
			benchmarks,
			families: [opus],
			plans: [{ ...plan, maxEffortByFamily: { [opus]: "low" } }],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: [],
		});
		expect(
			lines.map((line) => [
				line.key,
				line.points.map((p) => p.benchmark.effort),
			]),
		).toEqual([
			[`${opus}@api`, ["low", "max"]],
			[`${opus}@${maxPlan}`, ["low"]],
		]);
	});

	it("keeps the plan's discount for a family held to part of the cap", () => {
		// Fable spends the same weekly gauge per API dollar; it may only use half.
		const fable = familyId("claude-fable-5-2");
		const points = valuePoints({
			benchmarks: [
				benchmark("max", 8),
				{ ...benchmark("max", 8), family: fable, id: "fable-max" },
			],
			families: [opus, fable],
			plans: [
				{
					...plan,
					families: [opus, fable],
					weeklyShareByFamily: { [fable]: 0.5 },
				},
			],
			samples: [sample(0, 10, 120)],
			showApi: false,
			hiddenEfforts: [],
		});
		const multiple = (1200 * 52) / 12 / 200;
		expect(points.map((p) => [p.benchmark.family, p.costPerTaskUsd])).toEqual([
			[opus, 8 / multiple],
			[fable, 8 / multiple],
		]);
	});
});

describe("valueLines published allowances", () => {
	it("values each family by its own published allowance", () => {
		const haiku = familyId("claude-haiku-5-5");
		const goPlan: Plan = {
			...plan,
			monthlyPriceUsd: 10,
			families: [opus, haiku],
			publishedAllowance: {
				apiUsdPerMonthByFamily: { [opus]: 15, [haiku]: 60 },
				url: "https://example.com/limits",
				basis: "monthly usage by model",
			},
		};
		const points = valuePoints({
			benchmarks: [
				...benchmarks,
				{ ...benchmark("max", 8), family: haiku, id: "haiku-max" },
			],
			families: [opus, haiku],
			plans: [goPlan],
			samples: [],
			showApi: false,
			hiddenEfforts: [],
		});
		expect(
			points.map((p) => [
				p.benchmark.family,
				p.benchmark.effort,
				p.costPerTaskUsd,
			]),
		).toEqual([
			[opus, "low", 2 / 1.5],
			[opus, "max", 8 / 1.5],
			[haiku, "max", 8 / 6],
		]);
	});
});
