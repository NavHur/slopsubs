// OpenCode Go's monthly usage, regular token prices and limited-time
// promotions, which go-plans.ts turns into each tier's published allowance.

import type { GoPricing } from "./go-plans.ts";
import { halfPrice } from "./list-price.ts";

// Monthly usage on Go and Go Plus (opencode.ai/docs/go, 2026-11-06), in dollars
// at Go's token prices; go-plans.ts converts the off-list ones.
const OPENCODE_GO_USD: GoPricing["usageUsd"] = {
	"kimi-k3-1-pro": [15, 60],
	"kimi-k3": [15, 60],
	"kimi-k2-7-code": [60, 180],
	"gemini-4-argon": [30, 120],
	"step-5-preview": [15, 60],
	"minimax-m3-1-flash": [20, 80],
	"minimax-m3": [60, 180],
	"muse-spark-1-3": [60, 120],
	"muse-spark-1-2": [60, 120],
	"claude-haiku-5-5": [15, 60],
	"gpt-6-luna": [15, 60],
	"gpt-5-6-luna": [15, 60],
	"qwen3-7-plus": [60, 180],
	"qwen3-8-max": [15, 60],
	// Raised on the Console Go page (opencode.ai/console/go, rechecked 2026-11-23).
	"glm-5-3": [200, 400],
	"glm-5-2": [60, 180],
	"glm-5-3-flash": [60, 180],
	"longcat-2-0": [60, 240],
	"mimo-v2-6-pro": [15, 60],
	"mimo-v2-6-flash": [60, 120],
	"mimo-v2-5-pro": [15, 60],
	"mimo-v2-5-0424": [60, 120],
	hy3: [60, 240],
	// Go serves V4.1 Flash's 1017 build since 2026-10-19 (research/plans/opencode.json).
	// At peak prices, which match the list; off-peak usage goes twice as far.
	"deepseek-v4-1-flash-1017": [100, 200],
	"deepseek-v4-pro": [15, 60],
	"grok-4-7": [15, 60],
};
/** Go's docs, the source of its allowances, prices and promos. */
export const OPENCODE_DOCS = "https://opencode.ai/docs/go#usage-limits";

export const GO_PRICING: GoPricing = {
	usageUsd: OPENCODE_GO_USD,
	// Go's regular [input, output] $/MTok where it differs from the list price.
	offListRates: {
		"gemini-4-argon": [4, 20],
		// The Contributor variants, billed far below Meta's list price.
		"muse-spark-1-3": [0.1, 0.2],
		"muse-spark-1-2": [0.1, 0.2],
		"longcat-2-0": [0.3, 1.2],
		"mimo-v2-5-pro": [0.435, 0.87],
		"mimo-v2-5-0424": [0.14, 0.28],
		hy3: [0.14, 0.58],
	},
	// After endsOn build-plans refuses to run: delete the promo, then recheck token
	// prices (price) or the Console Go allowance and OPENCODE_GO_USD (allowance).
	url: OPENCODE_DOCS,
	promos: {
		"gemini-4-argon": {
			kind: "price",
			...halfPrice("Go", "Gemini 4 Argon", [2, 10], {
				endsOn: "2026-11-30",
				url: OPENCODE_DOCS,
			}),
		},
	},
};
