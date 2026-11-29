import { describe, expect, it } from "vite-plus/test";
import type {
	BenchmarkPoint,
	FamilyId,
	LimitSample,
	Plan,
	PlanId,
} from "./model";
import { valuePoints } from "./value";

const opus = "claude-opus-5-5" as FamilyId;
const maxPlan = "claude-max-20x" as PlanId;

const plan: Plan = {
	id: maxPlan,
	vendor: "Anthropic",
	lab: "anthropic",
	label: "Max 20x",
	monthlyPriceUsd: 200,
	harnesses: ["Claude Code"],
	families: [opus],
	limits: "weekly cap",
	includedApiCreditUsd: 0,
	allowanceKind: "rate-window",
	thirdPartyHarnessAllowed: false,
	confidence: "primary",
	sourceUrl: "https://example.com/pricing",
	reportedCap: null,
	publishedAllowance: null,
	weeklyShareByFamily: {},
	maxEffortByFamily: {},
	promotionByFamily: {},
};

function sample(start: number, end: number, apiUsd: number): LimitSample {
	return {
		plan: maxPlan,
		from: "2026-10-12T00:00:00Z",
		to: "2026-10-12T06:00:00Z",
		startUsedPercent: start,
		endUsedPercent: end,
		apiUsd,
		apiUsdByFamily: { [opus]: apiUsd },
		host: "mac",
	};
}

function benchmark(
	effort: "none" | "low" | "max",
	order: number,
): BenchmarkPoint {
	return {
		id: `${opus}-${effort}`,
		family: opus,
		name: "Claude Opus 5.5",
		lab: "anthropic",
		labName: "Anthropic",
		deprecated: false,
		effort,
		effortLabel: effort,
		effortOrder: order,
		score: 40 + order,
		costPerTaskUsd: order,
		tokensPerTask: 1000,
		secondsPerTask: 120,
		inputPricePerMTokUsd: 5,
		outputPricePerMTokUsd: 25,
	};
}

describe("valuePoints", () => {
	const benchmarks = [benchmark("max", 8), benchmark("low", 2)];

	it("divides API cost per task by the plan's value multiple", () => {
		const points = valuePoints({
			benchmarks,
			families: [opus],
			plans: [plan],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: [],
		});
		const multiple = (1200 * 52) / 12 / 200;
		expect(
			points.map((p) => [p.seriesId, p.benchmark.effort, p.costPerTaskUsd]),
		).toEqual([
			[`${opus}@api`, "low", 2],
			[`${opus}@api`, "max", 8],
			[`${opus}@${maxPlan}`, "low", 2 / multiple],
			[`${opus}@${maxPlan}`, "max", 8 / multiple],
		]);
	});

	it("leaves out hidden reasoning efforts", () => {
		const points = valuePoints({
			benchmarks: [benchmark("none", 0), ...benchmarks],
			families: [opus],
			plans: [plan],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: ["none", "max"],
		});
		expect(points.map((p) => p.benchmark.effort)).toEqual(["low", "low"]);
	});

	it("plots the non-reasoning variant first when shown", () => {
		const points = valuePoints({
			benchmarks: [...benchmarks, benchmark("none", 0)],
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

	it("omits plans that have not been measured", () => {
		const points = valuePoints({
			benchmarks,
			families: [opus],
			plans: [plan],
			samples: [],
			showApi: false,
			hiddenEfforts: [],
		});
		expect(points).toEqual([]);
	});

	it("plots only the efforts a plan serves", () => {
		const points = valuePoints({
			benchmarks,
			families: [opus],
			plans: [{ ...plan, maxEffortByFamily: { [opus]: "low" } }],
			samples: [sample(0, 10, 120)],
			showApi: true,
			hiddenEfforts: [],
		});
		expect(points.map((p) => [p.seriesId, p.benchmark.effort])).toEqual([
			[`${opus}@api`, "low"],
			[`${opus}@api`, "max"],
			[`${opus}@${maxPlan}`, "low"],
		]);
	});

	it("keeps the plan's discount for a family held to part of the cap", () => {
		// Fable spends the same weekly gauge per API dollar; it may only use half.
		const fable = "claude-fable-5-2" as FamilyId;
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

	it("values each family by its own published allowance", () => {
		const haiku = "claude-haiku-5-5" as FamilyId;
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

describe("valuePoints API lines", () => {
	const fable = "claude-fable-5-2" as FamilyId;
	const otherPlan = "other-plan" as PlanId;
	const benchmarks = [
		benchmark("low", 2),
		benchmark("max", 8),
		{ ...benchmark("max", 8), family: fable, id: "fable-max" },
	];
	const measured = [sample(0, 10, 120)];
	// A plan whose published allowance covers only the families named.
	function publishedPlan(
		id: PlanId,
		families: FamilyId[],
		covered: FamilyId[],
	) {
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
		input: Partial<Parameters<typeof valuePoints>[0]> = {},
	): FamilyId[] {
		const points = valuePoints({
			benchmarks,
			families: [opus, fable],
			plans: [plan],
			samples: measured,
			showApi: true,
			hiddenEfforts: [],
			...input,
		});
		const families = points
			.filter((p) => p.pricing.kind === "api")
			.map((p) => p.benchmark.family);
		return [...new Set(families)];
	}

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

	it("draws no API line for a family the plan lists but has no cap for", () => {
		const partial = publishedPlan(otherPlan, [opus, fable], [opus]);
		expect(apiFamilies({ plans: [partial], samples: [] })).toEqual([opus]);
	});

	it("draws no API line when every effort the plan serves is hidden", () => {
		const lowOnly = { ...plan, maxEffortByFamily: { [opus]: "low" } } as Plan;
		expect(apiFamilies({ plans: [lowOnly], hiddenEfforts: ["low"] })).toEqual(
			[],
		);
	});

	it("shows the API's efforts above the plan's cap", () => {
		const capped = { ...plan, maxEffortByFamily: { [opus]: "low" } } as Plan;
		const points = valuePoints({
			benchmarks,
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
