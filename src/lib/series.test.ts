import { describe, expect, it } from "vite-plus/test";
import type { FamilyId, Plan, PlanId } from "#/domain/model";
import type {
	PlottableBenchmark,
	Pricing,
	ValueLine,
	ValuePoint,
} from "#/domain/value";
import {
	buildSeries,
	groupByModel,
	modelEnd,
	pricingStyles,
	timedSeries,
} from "./series";
import type { Series } from "./series";

const haiku = "claude-haiku-5-5" as FamilyId;
const opus = "claude-opus-5-5" as FamilyId;

const basePlan: Plan = {
	id: "claude-max-20x" as PlanId,
	vendor: "Anthropic",
	lab: "anthropic",
	label: "Max 20x",
	monthlyPriceUsd: 200,
	harnesses: ["Claude Code"],
	families: [haiku, opus],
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

function plan(id: string, label: string): Pricing {
	return {
		kind: "plan",
		plan: { ...basePlan, id: id as PlanId, label },
		allowance: {
			apiUsd: 100,
			capApiUsd: 100,
			basis: "estimated",
			source: "x",
			by: "Theo",
			share: 1,
			fillsFaster: null,
		},
		valueMultiple: 1,
	};
}

function benchmark(family: FamilyId, order: number): PlottableBenchmark {
	return {
		id: `${family}-${order}`,
		family,
		name: family,
		lab: "anthropic",
		labName: "Anthropic",
		deprecated: false,
		effort: "max",
		effortLabel: "max",
		effortOrder: order,
		score: 40 + order,
		costPerTaskUsd: order,
		tokensPerTask: 1000,
		secondsPerTask: 120,
		inputPricePerMTokUsd: 5,
		outputPricePerMTokUsd: 25,
	};
}

function line(
	family: FamilyId,
	pricing: Pricing,
	[firstCost, ...costs]: [number, ...number[]],
): ValueLine {
	const key = `${family}@${pricing.kind === "api" ? "api" : pricing.plan.id}`;
	const at = (costPerTaskUsd: number, i: number) => ({
		lineKey: key,
		benchmark: benchmark(family, i),
		score: 40 + i,
		costPerTaskUsd,
		pricing,
	});
	return {
		key,
		family,
		pricing,
		points: [at(firstCost, 0), ...costs.map((c, i) => at(c, i + 1))],
	};
}

const api: Pricing = { kind: "api" };
const max = plan("claude-max-20x", "Max 20x");
const go = plan("opencode-go", "OpenCode Go");
const lines = [
	line(haiku, api, [0.02, 0.2]),
	line(opus, api, [0.5, 6]),
	line(haiku, max, [0.0006, 0.005]),
	line(opus, max, [0.01, 0.15]),
	line(haiku, go, [0.016, 0.14]),
];

describe("buildSeries", () => {
	it("gives each plan its own marker and keeps API lines apart", () => {
		const key = [...pricingStyles(buildSeries(lines)).values()];
		expect(key.map((s) => [s.label, s.isApi, s.marker])).toEqual([
			["API", true, "circle"],
			["Max 20x", false, "square"],
			["OpenCode Go", false, "diamond"],
		]);
	});

	it("keeps five plans and the API apart by marker", () => {
		const five = ["a", "b", "c", "d", "e"].map((id) => plan(id, id));
		const everyPricing = [api, ...five];
		const all = everyPricing.map((pricing, i) =>
			line(i % 2 ? haiku : opus, pricing, [1, 2]),
		);
		const markers = [...pricingStyles(buildSeries(all)).values()].map(
			(s) => s.marker,
		);
		expect(markers).toHaveLength(6);
		expect(new Set(markers).size).toBe(6);
	});

	it("gives a plan the same marker on every one of its lines", () => {
		const markers = (shown: ValueLine[]) =>
			buildSeries(shown).map((s) => [s.id, s.pricing.marker]);
		expect(
			markers([
				line(opus, max, [1]),
				line(haiku, go, [1]),
				line(opus, go, [1]),
			]),
		).toEqual([
			[`${opus}@claude-max-20x`, "square"],
			[`${haiku}@opencode-go`, "diamond"],
			[`${opus}@opencode-go`, "diamond"],
		]);
	});

	it("names model and plan on every line", () => {
		const labels = buildSeries(lines).map((s) => s.label);
		expect(labels).toContain("Haiku 5.5 · OpenCode Go");
		expect(labels).toContain("Opus 5.5 · API");
	});
});

describe("pricingStyles", () => {
	it("finds each plan's line style by plan id, and the API's by api", () => {
		const styles = pricingStyles(buildSeries(lines));
		expect(styles.get("api")?.isApi).toBe(true);
		expect(styles.get("opencode-go" as PlanId)?.marker).toBe("diamond");
	});

	it("has no style for a plan without lines", () => {
		const styles = pricingStyles(buildSeries(lines));
		expect(styles.has("claude-pro" as PlanId)).toBe(false);
	});
});

describe("groupByModel", () => {
	it("folds every pricing of a model into one entry", () => {
		const models = groupByModel(buildSeries(lines));
		expect(models.map((m) => [m.id, m.series.length])).toEqual([
			[haiku, 3],
			[opus, 2],
		]);
	});

	it("starts a model's label at its rightmost line end", () => {
		const [first] = groupByModel(buildSeries(lines));
		expect(modelEnd(first).costPerTaskUsd).toBe(0.2);
	});
});

describe("timedSeries", () => {
	it("leaves out a line with no timed points and keeps the others' styles", () => {
		const [untimed, ...rest] = buildSeries(lines);
		const untime = (p: ValuePoint): ValuePoint => ({
			...p,
			benchmark: { ...p.benchmark, secondsPerTask: null },
		});
		const [first, ...others] = untimed.points;
		const noTime: Series = {
			...untimed,
			points: [untime(first), ...others.map(untime)],
		};
		const timed = timedSeries([noTime, ...rest]);
		expect(timed.map((s) => s.id)).toEqual(rest.map((s) => s.id));
		expect(timed.map((s) => s.pricing)).toEqual(rest.map((s) => s.pricing));
	});
});
