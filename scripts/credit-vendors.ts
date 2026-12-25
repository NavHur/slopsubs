// Credit and spend rates from the vendors' pages (cited in research/plans/;
// Copilot's re-read 2026-12-01); JetBrains publishes none, so list price.

import type { CreditPlan } from "./credit-plans.ts";
import type { TokenRates } from "./list-price.ts";

const COPILOT_PLANS = "https://docs.github.com/en/copilot/get-started/plans";

function count(n: number) {
	return n.toLocaleString("en-US");
}

/** "1 AI credit = $0.01 USD", base plus flex credits a month. Copilot's
 * per-token prices (docs.github.com/en/copilot/reference/copilot-billing/
 * models-and-pricing) match list price; its Gemini 4 Argon and Carbon
 * promotion ended on 2026-11-30. */
export function copilot(baseCredits: number, flexCredits: number): CreditPlan {
	const usd = (baseCredits + flexCredits) / 100;
	return {
		monthlyCredit: usd,
		unit: "usd",
		rates: {},
		promos: {},
		url: COPILOT_PLANS,
		basis: (priceUsd) =>
			`$${usd} of usage at list price for $${priceUsd}: ${count(baseCredits)} base and ${count(flexCredits)} flex AI credits of $0.01, and GitHub says flex may change`,
	};
}

/** Ollama's rate table (2026-12-24) matches list price except on these models. */
const OLLAMA_OFF_LIST_RATES = {
	"minimax-m3": [0.6, 2.4],
	"gpt-oss-20b": [0.07, 0.3],
	"nemotron-3-ultra-550b-a55b": [0.1, 3],
	"amazon-ergo": [1.1, 3.3],
	"reflection-beam": [0.125, 0.4],
	"nemotron-3-5-super-vl": [0.19, 0.63],
} satisfies Record<string, TokenRates>;

export function ollama(creditUsd: number): CreditPlan {
	return {
		monthlyCredit: creditUsd,
		unit: "usd",
		rates: OLLAMA_OFF_LIST_RATES,
		promos: {},
		url: "https://ollama.com/pricing",
		basis: (priceUsd) =>
			`$${creditUsd} of usage credits a month for $${priceUsd}, at Ollama's per-model rates: list price, except MiniMax M3, gpt-oss-20b, Nemotron 3 Ultra, Nemotron 3.5 Super, Amazon Ergo and Beam (input and output blended 3:1). Ollama prices off-peak usage separately, which isn't counted`,
	};
}

/** "Each AI credit equals $1 USD"; JetBrains publishes no per-model rates. */
export function jetbrains(credits: number): CreditPlan {
	return {
		monthlyCredit: credits,
		unit: "usd",
		rates: {},
		promos: {},
		url: "https://www.jetbrains.com/help/ai-assistant/licensing-and-subscriptions.html",
		basis: (priceUsd) =>
			`${credits} AI credits of $1 a month for $${priceUsd}. JetBrains doesn't publish its per-model rates, so this assumes list price`,
	};
}

/** "$20 of agent usage included each month at API rates". */
export function warp(usd: number): CreditPlan {
	return {
		monthlyCredit: usd,
		unit: "usd",
		rates: {},
		promos: {},
		url: "https://www.warp.dev/pricing",
		basis: (priceUsd) =>
			`$${usd} of agent usage a month at API rates, for $${priceUsd}`,
	};
}

/** MiMo's credits per token: V2.6 Pro 300 in and 600 out, Flash 100 and 200. */
const MIMO_RATES = {
	"mimo-v2-6-pro": [300e6, 600e6],
	"mimo-v2-6-flash": [100e6, 200e6],
} satisfies Record<string, TokenRates>;
export function mimo(billions: number): CreditPlan {
	return {
		monthlyCredit: billions * 1e9,
		unit: "credits",
		rates: MIMO_RATES,
		promos: {},
		url: "https://mimo.mi.com/static/docs/price/token-plan.md",
		basis: (priceUsd) =>
			`${billions} billion credits a month for $${priceUsd}, at MiMo's per-token credit rates, valued at list price (input and output blended 3:1, no cache discount, at peak hours)`,
	};
}
