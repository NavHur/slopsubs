import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import plansJson from "../src/data/plans.json";
import { FamilyIdSchema, PlanIdSchema } from "../src/domain/model.ts";
import type { Plan } from "../src/domain/model.ts";
import { planValue } from "../src/domain/value.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import {
	type CreditPlan,
	creditAllowance as creditAllowanceEffect,
	creditPromotions,
} from "./credit-plans.ts";
import { ollama } from "./credit-vendors.ts";
import type { TokenRates } from "./list-price.ts";

function creditAllowance(...args: Parameters<typeof creditAllowanceEffect>) {
	return Effect.runSync(creditAllowanceEffect(...args));
}

const WEEKS_PER_MONTH = 52 / 12;
const sonnet = Schema.decodeSync(FamilyIdSchema)("claude-sonnet-5-5");
const argon = Schema.decodeSync(FamilyIdSchema)("gemini-4-argon");

const LIST = new Map<string, TokenRates>([
	[sonnet, [2, 10]],
	[argon, [4, 20]],
]);
function listRates(family: string) {
	return Effect.succeed(requireValue(LIST.get(family), family));
}

const copilot: CreditPlan = {
	monthlyCredit: 15,
	unit: "usd",
	rates: {},
	promos: {
		[argon]: {
			rates: [2, 10],
			promotion: {
				summary: "half price",
				endsOn: "2026-11-30",
				url: "https://example.com/rates",
			},
		},
	},
	url: "https://example.com/plans",
	basis: (price) => `$15 of usage at list price for $${price}`,
};

/** A shipped plan around a credit plan's allowance. */
function shipped(credit: CreditPlan, priceUsd: number): Plan {
	return {
		id: Schema.decodeSync(PlanIdSchema)("copilot-pro"),
		vendor: "Copilot",
		lab: "github",
		label: "Copilot Pro",
		monthlyPriceUsd: priceUsd,
		harnesses: ["Copilot CLI"],
		families: [sonnet, argon],
		limits: "1,500 credits",
		allowanceKind: "credit",
		includedApiCreditUsd: 0,
		thirdPartyHarnessAllowed: true,
		confidence: "primary",
		sourceUrl: "https://example.com/plans",
		reportedCap: null,
		publishedAllowance: creditAllowance(
			credit,
			priceUsd,
			[sonnet, argon],
			listRates,
		),
		weeklyShareByFamily: {},
		maxEffortByFamily: {},
		promotionByFamily: creditPromotions(credit, [sonnet, argon]),
	};
}

describe("a credit plan", () => {
	const plan = shipped(copilot, 10);
	const { families } = planValue(plan, []);
	const sonnetValue = families.get(sonnet);

	it("gives a list-priced model the credit over the weeks of a month", () => {
		expect(sonnetValue?.allowance.apiUsd).toBeCloseTo(15 / WEEKS_PER_MONTH);
		expect(sonnetValue?.allowance.basis).toBe("published");
	});

	it("is worth its credit ratio over the API", () => {
		expect(sonnetValue?.valueMultiple).toBeCloseTo(1.5);
	});

	it("stretches the credit over a promoted model's discount", () => {
		expect(families.get(argon)?.valueMultiple).toBeCloseTo(3);
		expect(plan.promotionByFamily[argon]?.summary).toBe("half price");
	});

	it("counts only the promotions of models the plan includes", () => {
		expect(creditPromotions(copilot, [sonnet])).toEqual({});
		expect(Object.keys(creditPromotions(copilot, [sonnet, argon]))).toEqual([
			argon,
		]);
	});

	it("divides a model billed above list price by the markup", () => {
		const marked: CreditPlan = {
			...copilot,
			promos: {},
			rates: { [sonnet]: [4, 20] },
		};
		const allowance = creditAllowance(marked, 10, [sonnet], listRates);
		expect(allowance.apiUsdPerMonthByFamily[sonnet]).toBeCloseTo(7.5);
	});

	it("says what the credit buys for the plan's price", () => {
		expect(plan.publishedAllowance?.basis).toBe(
			"$15 of usage at list price for $10",
		);
	});
});

describe("a credit plan in the vendor's own credits", () => {
	const mimo: CreditPlan = {
		monthlyCredit: 4.1e9,
		unit: "credits",
		rates: { [sonnet]: [300e6, 600e6] },
		promos: {},
		url: "https://example.com/mimo",
		basis: () => "credits",
	};

	it("values the credits' tokens at list price", () => {
		const allowance = creditAllowance(mimo, 6, [sonnet], listRates);
		// 4.1B credits buy 4.1e9 / 375e6 MTok at the 3:1 blend, $4 a MTok at list.
		expect(allowance.apiUsdPerMonthByFamily[sonnet]).toBeCloseTo(
			(4.1e9 / 375e6) * 4,
		);
	});

	it("refuses a model it has no credit rate for", () => {
		expect(() => creditAllowance(mimo, 6, [argon], listRates)).toThrow(
			/gemini-4-argon: no credit rate/,
		);
	});
});

describe("the shipped credit plans", () => {
	it("states the 3:1 uncached blend MiMo's credit conversion assumes", () => {
		const plan = plansJson.find((p) => p.id === "mimo-token-pro");
		expect(plan?.publishedAllowance?.basis).toMatch(
			/blended 3:1, no cache discount/,
		);
	});
});

describe("Ollama's own rates", () => {
	// Fixture list rates: the live ones move with each refresh.
	it.each<[string, TokenRates, number]>([
		// $60 at $0.07/$0.30 (3:1 blend $0.1275), and a list blend of $0.175.
		["gpt-oss-20b", [0.1, 0.4], 60 * (0.175 / 0.1275)],
		// $60 at $0.10/$3.00 (3:1 blend $0.825), and a list blend of $1.25.
		["nemotron-3-ultra-550b-a55b", [1, 2], 60 * (1.25 / 0.825)],
		// $60 at $1.10/$3.30 (3:1 blend $1.65), and a list blend of $1.50.
		["amazon-ergo", [1, 3], 60 * (1.5 / 1.65)],
		// $60 at $0.125/$0.40 (3:1 blend $0.19375), and a list blend of $0.5375.
		["reflection-beam", [0.35, 1.1], 60 * (0.5375 / 0.19375)],
		// $60 at $0.19/$0.63 (3:1 blend $0.30), and a list blend of $0.2375.
		["nemotron-3-5-super-vl", [0.15, 0.5], 60 * (0.2375 / 0.3)],
	])("values the credit on %s at them", (id, list, usd) => {
		const family = Schema.decodeSync(FamilyIdSchema)(id);
		const allowance = creditAllowance(ollama(60), 20, [family], () =>
			Effect.succeed(list),
		);
		expect(allowance.apiUsdPerMonthByFamily[family]).toBeCloseTo(usd);
	});
});

describe("the shipped Ollama plans", () => {
	it.each(["ollama-pro", "ollama-max"])(
		"%s credits the current models its rate table lists",
		(id) => {
			const credits = plansJson.find((p) => p.id === id)?.publishedAllowance
				?.apiUsdPerMonthByFamily;
			expect(credits?.["gpt-oss-20b"]).toBeTypeOf("number");
			expect(credits?.["nemotron-3-ultra-550b-a55b"]).toBeTypeOf("number");
			expect(credits?.["amazon-ergo"]).toBeTypeOf("number");
			expect(credits?.["reflection-beam"]).toBeTypeOf("number");
			expect(credits?.["inkling-2-small"]).toBeTypeOf("number");
			expect(credits?.["nemotron-3-5-super-vl"]).toBeTypeOf("number");
		},
	);

	it.each(["ollama-pro", "ollama-max"])(
		"%s credits Muse Spark Open, which its rate table lists",
		(id) => {
			const plan = plansJson.find((p) => p.id === id);
			const credit =
				plan?.publishedAllowance?.apiUsdPerMonthByFamily["muse-spark-open"];
			expect(credit).toBeGreaterThan(0);
		},
	);
});
