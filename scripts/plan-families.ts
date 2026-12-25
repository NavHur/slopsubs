// Each plan's benchmarked families, sidebar group, chart label and cap source.
// import-benchmarks keeps the AA models these name; build-plans builds from them.

import type { Effort, Promotion } from "../src/domain/model.ts";
import {
	type CapSource,
	credit,
	goTier,
	reportedMultiple,
	tierLadder,
	UNMEASURED,
	weeklyCredits,
} from "./cap-source.ts";
import {
	CLAUDE_HOLIDAY_2026,
	CLAUDE_TIMES_PRO,
	CLAUDE_ULTRA,
} from "./claude-caps.ts";
import { copilot, jetbrains, mimo, ollama, warp } from "./credit-vendors.ts";
import { GO_PRICING } from "./go-pricing.ts";
import { MUSE_EVERYDAY, MUSE_TIMES_EVERYDAY } from "./muse-caps.ts";
import {
	CLAUDE,
	COPILOT_PRO,
	COPILOT_PREMIUM,
	CODEX,
	GO,
	COPILOT,
	OLLAMA,
	JETBRAINS,
	WARP,
	MIMO,
	ZAI,
	GOOGLE,
	GOOGLE_FAMILIES,
	KIMI,
	KIMI_PLUS,
	MINIMAX,
	MUSE,
	X,
} from "./plan-vendors.ts";
import {
	CODEX_PLUS,
	CODEX_PRO,
	GOOGLE_PRO,
	GOOGLE_PRO_DEAL,
	GOOGLE_ULTRA_5X,
	GOOGLE_ULTRA_20X,
} from "./reported-multiples.ts";
import { zai, ZAI_FLASH_PROMO } from "./weekly-credit-caps.ts";

const CLAUDE_CODE = {
	lab: "anthropic",
	vendor: "Claude Code",
	usagePromotion: { offer: CLAUDE_HOLIDAY_2026 },
};

/** "Fable included, up to half your weekly limit" (claude.com/pricing). */
const FABLE_HALF = { "claude-fable-5-2": 0.5 };

/** How a plan is shown and which of its models the site benchmarks. */
export type PlanEntry = {
	/** The plan provider's id, such as "anthropic"; not every model it includes
	 * comes from that lab. */
	lab: string;
	/** The harness people buy the plan for, which groups it in the list. */
	vendor: string;
	/** A chart label, where the researched label is too long for one. */
	shortLabel?: string;
	families: string[];
	includedApiCreditUsd?: number;
	weeklyShareByFamily?: Record<string, number>;
	/** Lowest effort the plan serves for a family, where above its minimum. */
	minEffortByFamily?: Readonly<Record<string, Effort>>;
	/** Highest effort the plan serves for a family, where below its maximum. */
	maxEffortByFamily?: Readonly<Record<string, Effort>>;
	/** Where the plan's usage cap comes from: exactly one source. */
	cap: CapSource;
	/** An offer that raises the cap of its families while it runs. The cap
	 * stays the regular one, so the site can show either. */
	usagePromotion?: {
		offer: Required<Promotion>;
		/** The families the offer covers, when it leaves some out. */
		families?: readonly string[];
	};
};

const GLM_CODING = {
	...ZAI,
	usagePromotion: { offer: ZAI_FLASH_PROMO, families: ["glm-5-3-flash"] },
};

/** Google AI Pro at a deal price: the same plan, so Pro's usage. */
const GOOGLE_PRO_DEAL_ENTRY: PlanEntry = {
	...GOOGLE,
	families: GOOGLE_FAMILIES,
	cap: reportedMultiple(GOOGLE_PRO_DEAL),
};
function claudeTier(times: number) {
	return tierLadder(CLAUDE_ULTRA, times);
}
function museTier(times: number) {
	return tierLadder(MUSE_EVERYDAY, times);
}

/** Each plan's families, how it is grouped and labelled, and its cap source. */
export const PLAN_FAMILIES = {
	"claude-pro": {
		...CLAUDE_CODE,
		families: CLAUDE,
		cap: claudeTier(CLAUDE_TIMES_PRO.pro),
	},
	// Max and Ultra include Fable at half the weekly limit, plus API credit
	// (claude.com/pricing, 2026-11-09). Fable 5.2 replaced the legacy 5.1.
	"claude-max-5x": {
		...CLAUDE_CODE,
		families: [...CLAUDE, "claude-fable-5-2"],
		includedApiCreditUsd: 100,
		weeklyShareByFamily: FABLE_HALF,
		cap: claudeTier(CLAUDE_TIMES_PRO.max),
	},
	"claude-max-20x": {
		...CLAUDE_CODE,
		families: [...CLAUDE, "claude-fable-5-2"],
		includedApiCreditUsd: 200,
		weeklyShareByFamily: FABLE_HALF,
		cap: claudeTier(CLAUDE_TIMES_PRO.ultra),
	},
	"chatgpt-plus": { ...CODEX, cap: reportedMultiple(CODEX_PLUS) },
	"chatgpt-pro-100": { ...CODEX, cap: reportedMultiple(CODEX_PRO) },
	"chatgpt-pro-200": { ...CODEX, cap: reportedMultiple(CODEX_PRO) },
	"chatgpt-pro-500": { ...CODEX, cap: reportedMultiple(CODEX_PRO) },
	"opencode-go": {
		...GO,
		shortLabel: "OpenCode Go",
		cap: goTier(GO_PRICING, 0),
	},
	"opencode-go-plus": {
		...GO,
		shortLabel: "OpenCode Go Plus",
		cap: goTier(GO_PRICING, 1),
	},
	"copilot-pro": {
		...COPILOT,
		shortLabel: "Copilot Pro",
		families: COPILOT_PRO,
		cap: credit(copilot(1000, 500)),
	},
	"copilot-pro-plus": {
		...COPILOT,
		shortLabel: "Copilot Pro+",
		families: COPILOT_PREMIUM,
		cap: credit(copilot(3900, 3100)),
	},
	"copilot-max": {
		...COPILOT,
		shortLabel: "Copilot Max",
		families: COPILOT_PREMIUM,
		cap: credit(copilot(10000, 10000)),
	},
	"ollama-pro": {
		...OLLAMA,
		shortLabel: "Ollama Pro",
		cap: credit(ollama(60)),
	},
	"ollama-max": {
		...OLLAMA,
		shortLabel: "Ollama Max",
		cap: credit(ollama(300)),
	},
	"jetbrains-ai-pro": { ...JETBRAINS, cap: credit(jetbrains(10)) },
	"jetbrains-ai-ultimate": { ...JETBRAINS, cap: credit(jetbrains(35)) },
	"warp-build": { ...WARP, cap: credit(warp(20)) },
	"warp-max": { ...WARP, cap: credit(warp(200)) },
	"mimo-token-lite": {
		...MIMO,
		shortLabel: "MiMo Lite",
		cap: credit(mimo(4.1)),
	},
	"mimo-token-standard": {
		...MIMO,
		shortLabel: "MiMo Standard",
		cap: credit(mimo(11)),
	},
	"mimo-token-pro": { ...MIMO, shortLabel: "MiMo Pro", cap: credit(mimo(38)) },
	"mimo-token-max": { ...MIMO, shortLabel: "MiMo Max", cap: credit(mimo(82)) },
	"zai-glm-coding-lite": {
		...GLM_CODING,
		shortLabel: "GLM Coding Lite",
		cap: weeklyCredits(zai(10_000)),
	},
	"zai-glm-coding-pro": {
		...GLM_CODING,
		shortLabel: "GLM Coding Pro",
		cap: weeklyCredits(zai(60_000)),
	},
	"zai-glm-coding-max": {
		...GLM_CODING,
		shortLabel: "GLM Coding Max",
		cap: weeklyCredits(zai(140_000)),
	},
	"google-ai-pro": {
		...GOOGLE,
		families: GOOGLE_FAMILIES,
		cap: reportedMultiple(GOOGLE_PRO),
	},
	// The same Pro plan at promotional prices, so the same usage.
	"google-ai-pro-deal-4-99": GOOGLE_PRO_DEAL_ENTRY,
	"google-ai-pro-deal-9-99": GOOGLE_PRO_DEAL_ENTRY,
	"google-ai-ultra-5x": {
		...GOOGLE,
		families: GOOGLE_FAMILIES,
		cap: reportedMultiple(GOOGLE_ULTRA_5X),
	},
	"google-ai-ultra-20x": {
		...GOOGLE,
		families: GOOGLE_FAMILIES,
		cap: reportedMultiple(GOOGLE_ULTRA_20X),
	},
	// Kimi's tier multiples are secondary only, so its plans carry none.
	"kimi-plus": {
		...KIMI,
		shortLabel: "Kimi Plus",
		families: KIMI_PLUS,
		cap: UNMEASURED,
	},
	"kimi-pro": { ...KIMI, cap: UNMEASURED },
	"kimi-max": { ...KIMI, cap: UNMEASURED },
	"kimi-ultra": { ...KIMI, cap: UNMEASURED },
	"minimax-m-plan-go": {
		...MINIMAX,
		shortLabel: "MiniMax Go",
		cap: UNMEASURED,
	},
	"minimax-m-plan-explore": {
		...MINIMAX,
		shortLabel: "MiniMax Explore",
		cap: UNMEASURED,
	},
	"minimax-m-plan-build": {
		...MINIMAX,
		shortLabel: "MiniMax Build",
		cap: UNMEASURED,
	},
	"muse-code-everyday": {
		...MUSE,
		shortLabel: "Muse Everyday",
		cap: museTier(MUSE_TIMES_EVERYDAY.everyday),
	},
	"muse-code-high": {
		...MUSE,
		shortLabel: "Muse High",
		cap: museTier(MUSE_TIMES_EVERYDAY.high),
	},
	"muse-code-power": {
		...MUSE,
		shortLabel: "Muse Power",
		cap: museTier(MUSE_TIMES_EVERYDAY.power),
	},
	"muse-code-maximum": {
		...MUSE,
		shortLabel: "Muse Maximum",
		cap: museTier(MUSE_TIMES_EVERYDAY.maximum),
	},
	"x-subscription-plus": { ...X, shortLabel: "X Plus", cap: UNMEASURED },
	"x-subscription-premium": { ...X, shortLabel: "X Premium", cap: UNMEASURED },
	"x-subscription-super": { ...X, shortLabel: "X Super", cap: UNMEASURED },
	"x-subscription-ultra": { ...X, shortLabel: "X Ultra", cap: UNMEASURED },
} satisfies Record<string, PlanEntry>;

/** Every family some plan covers: the families the importers must find. */
export const COVERED_FAMILIES: ReadonlySet<string> = new Set(
	Object.values<PlanEntry>(PLAN_FAMILIES).flatMap((plan) => plan.families),
);
