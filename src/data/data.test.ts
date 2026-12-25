import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import type { AaEvalId } from "#/domain/eval-units";
import { ChartDataSchema, LimitSamples, Plans } from "#/domain/model";
import { planValue } from "#/domain/value";
import aaEvalsJson from "./aa-evals.json";
import chartJson from "./chart-benchmarks.json";
import plansJson from "./plans.json";
import samplesJson from "./samples.json";

// The client trusts these files without parsing, so each must already equal
// its schema's output; this catches hand edits the scripts did not make.
describe("shipped data", () => {
	it.each([
		["chart-benchmarks.json", ChartDataSchema, chartJson],
		["plans.json", Plans, plansJson],
		["samples.json", LimitSamples, samplesJson],
	] as const)("%s is what its schema outputs", (_file, schema, json) => {
		expect(Schema.decodeUnknownSync(schema)(json)).toEqual(json);
	});

	it("has a reported rate for every model its samples spent on", () => {
		const plans = Schema.decodeUnknownSync(Plans)(plansJson);
		const samples = Schema.decodeUnknownSync(LimitSamples)(samplesJson);
		const ids = plans.map((plan) => plan.id);
		for (const sample of samples) expect(ids).toContain(sample.plan);
		for (const plan of plans)
			expect(() => planValue(plan, samples)).not.toThrow();
	});
});

const aNumber: unknown = expect.any(Number);

// AA's eval pages embed tokens and time for few models, so the importer carries
// them forward by family and effort; a renamed family or effort drops them.
describe("aa-evals.json", () => {
	it("keeps tokens and time per task for qwen3-8-max@xhigh's AA evals", () => {
		const rows = aaEvalsJson.rows.filter(
			(r) => r.family === "qwen3-8-max" && r.effort === "xhigh",
		);
		// AA v5.1 publishes only these six scores for this effort.
		const retained = [
			"aa-briefcase",
			"terminalbench-4-1",
			"frontiercode-2-0",
			"omniscience",
			"hle-diamond",
			"terminal-bench-science",
		] satisfies AaEvalId[];

		for (const evalId of retained) {
			const r = rows.find((row) => row.eval === evalId);
			expect(r).toMatchObject({
				eval: evalId,
				tokensPerTask: aNumber,
				secondsPerTask: aNumber,
			});
		}
	});
});

const decodePlans = Schema.decodeUnknownSync(Plans);

function familiesOf(planId: string) {
	return plansJson.find((plan) => plan.id === planId)?.families;
}

const googlePlans = [
	"google-ai-pro",
	"google-ai-pro-deal-4-99",
	"google-ai-pro-deal-9-99",
	"google-ai-ultra-5x",
	"google-ai-ultra-20x",
];

const copilotPlans = ["copilot-pro", "copilot-pro-plus", "copilot-max"];

const premiumGptFamilies = ["gpt-6-2-astra", "gpt-6-2-sol", "gpt-6-3-astra"];

// The vendors' model tables, read 2026-12-20: antigravity.google/docs/models
// and docs.github.com/en/copilot/get-started/plans.
describe("plans.json model lineups", () => {
	it.each(googlePlans)(
		"%s charts Carbon but not the Enterprise-only Argon or 3.8 Flash",
		(planId) => {
			const families = familiesOf(planId);
			expect(families).toContain("gemini-4-carbon");
			expect(families).not.toContain("gemini-4-argon");
			expect(families).not.toContain("gemini-3-8-flash");
		},
	);

	it.each(copilotPlans)(
		"%s charts Kimi K3.1 Pro but not Argon, 3.8 Flash or Kimi K3",
		(planId) => {
			const families = familiesOf(planId);
			expect(families).toContain("kimi-k3-1-pro");
			for (const dropped of ["gemini-4-argon", "gemini-3-8-flash", "kimi-k3"])
				expect(families).not.toContain(dropped);
		},
	);

	it("excludes premium GPT families from Copilot Pro", () => {
		const families = familiesOf("copilot-pro");
		for (const family of premiumGptFamilies)
			expect(families).not.toContain(family);
	});

	it.each(["copilot-pro-plus", "copilot-max"])(
		"%s charts GPT-6.2 Astra, GPT-6.2 Sol and GPT-6.3 Astra",
		(planId) => {
			expect(familiesOf(planId)).toEqual(
				expect.arrayContaining(premiumGptFamilies),
			);
		},
	);
});

// Ollama's rate table, Z.ai's coding plan overview, Copilot's plans page, Warp's
// model page and Kimi's membership page, read 2026-12-24.
describe("plans.json against the vendors' pages", () => {
	it.each([
		["copilot-pro", ["claude-sonnet-5-6"]],
		["copilot-pro-plus", ["claude-opus-5-6", "claude-sonnet-5-6"]],
		["copilot-max", ["claude-opus-5-6", "claude-sonnet-5-6"]],
		["warp-build", ["claude-opus-5-6", "gpt-6-3-astra", "gemini-4-neon"]],
		["warp-max", ["claude-opus-5-6", "gpt-6-3-astra", "gemini-4-neon"]],
		["ollama-pro", ["glm-5-4", "tencent-hy4", "deepseek-v4-1-flash"]],
		["zai-glm-coding-lite", ["glm-5-4"]],
		["kimi-plus", ["kimi-k3-2-flash"]],
	])("%s serves %j", (planId, served) => {
		expect(familiesOf(planId)).toEqual(expect.arrayContaining(served));
	});

	it("leaves Opus 5.6 off Copilot Pro", () => {
		expect(familiesOf("copilot-pro")).not.toContain("claude-opus-5-6");
	});

	it.each([
		// $60 at $0.07/$0.30 blends to 471 MTok, and list is $0.05/$0.22.
		["gpt-oss-20b", 60 * (0.0925 / 0.1275)],
		// $60 at $0.10/$3.00, and list is $0.60/$2.40.
		["nemotron-3-ultra-550b-a55b", 60 * (1.05 / 0.825)],
	])("values Ollama Pro's credit on %s at Ollama's own rate", (family, usd) => {
		const pro = decodePlans(plansJson).find((p) => p.id === "ollama-pro");
		expect(pro?.publishedAllowance?.apiUsdPerMonthByFamily[family]).toBeCloseTo(
			usd,
		);
	});

	it("doubles only GLM-5.3-Flash on Z.ai's plans until January 31", () => {
		const lite = decodePlans(plansJson).find(
			(p) => p.id === "zai-glm-coding-lite",
		);
		const promotions = lite?.promotionByFamily ?? {};
		expect(Object.keys(promotions)).toEqual(["glm-5-3-flash"]);
		expect(promotions["glm-5-3-flash"]).toMatchObject({
			endsOn: "2027-01-31",
			usageFactor: 2,
		});
	});
});

describe("dataset validation", () => {
	const mark = {
		plan: "claude-max-20x",
		from: "2026-02-27T09:00:00Z",
		to: "2026-02-27T10:00:00Z",
		startUsedPercent: 10,
		endUsedPercent: 20,
		apiUsd: 3,
		apiUsdByFamily: { "claude-opus-5-5": 3 },
		host: "test",
	};

	it("rejects an impossible calendar date", () => {
		const decode = Schema.decodeUnknownSync(LimitSamples);
		expect(() => decode([{ ...mark, from: "2026-02-30T09:00:00Z" }])).toThrow(
			/calendar date/,
		);
	});

	it("rejects a sample whose weekly gauge does not rise", () => {
		const decode = Schema.decodeUnknownSync(LimitSamples);
		expect(() =>
			decode([{ ...mark, startUsedPercent: mark.endUsedPercent }]),
		).toThrow(/endUsedPercent must exceed startUsedPercent/);
	});

	it.each([{}, { "claude-opus-5-5": 1.5 }])(
		"rejects a sample whose spend by model, %o, misses its total",
		(apiUsdByFamily) => {
			const decode = Schema.decodeUnknownSync(LimitSamples);
			expect(() => decode([{ ...mark, apiUsdByFamily }])).toThrow(
				/apiUsd must equal the sum of apiUsdByFamily/,
			);
		},
	);
});

describe("dataset family keys", () => {
	it("rejects a reported cap with a blank family key instead of dropping it", () => {
		const plan = {
			...plansJson[0],
			reportedCap: {
				weeklyCapApiUsdByFamily: { "": 20, valid: 30 },
				by: "test",
				url: "https://example.com/",
				basis: "test",
			},
		};
		expect(() => Schema.decodeUnknownSync(Plans)([plan])).toThrow(
			/length of at least 1/,
		);
	});

	it("rejects a boost keyed by a blank family instead of dropping it", () => {
		const plan = {
			...plansJson[0],
			reportedCap: {
				weeklyCapApiUsdByFamily: { valid: 30 },
				boostByFamily: {
					"": { factor: 3, url: "https://example.com/", note: "test" },
				},
				by: "test",
				url: "https://example.com/",
				basis: "test",
			},
		};
		expect(() => Schema.decodeUnknownSync(Plans)([plan])).toThrow(
			/length of at least 1/,
		);
	});
});
