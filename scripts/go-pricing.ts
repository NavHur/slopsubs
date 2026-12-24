// OpenCode Go's monthly usage, regular token prices and limited-time
// promotions, which go-plans.ts turns into each tier's published allowance.

import type { GoPricing } from "./go-plans.ts";

/** Go's plan page, the source of its allowances, prices and promos. */
const OPENCODE_GO_PAGE = "https://opencode.ai/go";

// Monthly usage on Go and Go Plus (opencode.ai/go, 2026-12-24), in dollars at
// Go's token prices. Go's models without an AA page are in research/plans.md.
const OPENCODE_GO_USD: GoPricing["usageUsd"] = {
	"kimi-k3-1-pro": [60, 120],
	"kimi-k3-2-flash": [15, 60],
	"kimi-k3": [15, 60],
	"gemini-4-argon": [15, 60],
	"step-5": [15, 60],
	"minimax-m4": [15, 60],
	"minimax-m3-1-flash": [20, 80],
	"minimax-m3": [60, 180],
	"muse-ember-1-1": [60, 240],
	"subq-savant-1-5": [30, 120],
	"claude-haiku-5-5": [15, 60],
	"gpt-6-luna": [15, 60],
	"gpt-5-6-luna": [15, 60],
	"qwen4-max": [15, 60],
	"qwen3-8-max": [15, 60],
	"qwen3-7-plus": [60, 180],
	"glm-5-4": [15, 60],
	"glm-5-3": [200, 400],
	"glm-5-3-flash": [60, 180],
	"mimo-v2-6-pro": [15, 60],
	"mimo-v2-6-flash": [60, 120],
	"tencent-hy4": [60, 240],
	// DeepSeek at peak prices, which match the list; off-peak usage goes twice
	// as far. Go serves V4.1 Flash's 1214 build.
	"deepseek-v4-1-flash": [100, 200],
	"deepseek-v4-pro": [15, 60],
	"grok-4-7": [15, 60],
};

export const GO_PRICING: GoPricing = {
	usageUsd: OPENCODE_GO_USD,
	// Go's regular [input, output] $/MTok where it differs from the list price:
	// nowhere since the 2026-12-24 check.
	offListRates: {},
	url: OPENCODE_GO_PAGE,
	// A promo past its endsOn makes build-plans refuse to run: delete it, then
	// recheck its price rates or the Go allowance and OPENCODE_GO_USD.
	promos: {},
};
