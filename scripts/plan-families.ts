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
	CODEX_PLUS,
	CODEX_PRO,
	GOOGLE_PRO,
	GOOGLE_PRO_DEAL,
	GOOGLE_ULTRA_5X,
	GOOGLE_ULTRA_20X,
} from "./reported-multiples.ts";
import { zai } from "./weekly-credit-caps.ts";

// Codex Plus and all Pro tiers retain earlier models alongside GPT-6.3 Astra
// (learn.chatgpt.com/docs/pricing, 2026-12-12).
const OPENAI = [
	"gpt-6-3-astra",
	"gpt-6-2-astra",
	"gpt-6-2-sol",
	"gpt-6-astra",
	"gpt-6-1-sol",
	"gpt-6-1-terra",
	"gpt-6-luna",
];
// Opus and Sonnet 5.6 replaced 5.5 on every paid plan
// (anthropic.com/claude-opus-5-6-and-sonnet-5-6, 2026-12-21).
const CLAUDE = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"];
const OPENCODE_GO = Object.keys(GO_PRICING.usageUsd);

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
	/** An offer that raises the cap of every family here while it runs. The cap
	 * stays the regular one, so the site can show either. */
	usagePromotion?: Required<Promotion>;
};

// The benchmarked models each credit plan serves, from the vendors' model
// pages. A deprecated family stays while its vendor still names it.
/** Copilot's models on every plan; Pro+ and Max add the premium ones
 * (docs.github.com/en/copilot/get-started/plans, 2026-12-20). MAI Code 2 is
 * on every plan too, but AA has no score for it. */
const COPILOT_PRO = [
	"claude-sonnet-5-5",
	"claude-haiku-5-5",
	"gpt-6-1-terra",
	"gpt-6-luna",
	"gpt-5-6-luna",
	"gemini-4-hydrogen",
	"gemini-helium",
	"grok-4-7",
	"kimi-k3-1-pro",
];
const COPILOT_PREMIUM = [
	"claude-opus-5-5",
	"claude-fable-5-2",
	"gpt-6-3-astra",
	"gpt-6-2-astra",
	"gpt-6-2-sol",
	"gpt-6-astra",
	"gpt-6-1-sol",
	"gemini-4-carbon",
	"gemini-4-neon",
	...COPILOT_PRO,
];
const OLLAMA_CLOUD = [
	"glm-5-3",
	"glm-5-3-flash",
	"glm-5-2",
	"kimi-k3-1-pro",
	"kimi-k3",
	"kimi-k2-7-code",
	"deepseek-v4-pro",
	"minimax-m3",
	"minimax-m3-1-flash",
	"mimo-v2-6-pro",
	"mimo-v2-6-flash",
	"mistral-large-4",
	"muse-spark-open",
	"gpt-oss-120b",
	"gpt-oss-20b",
	"nemotron-3-ultra-550b-a55b",
];
const JETBRAINS_AI = [
	"claude-opus-5-5",
	"claude-sonnet-5-5",
	"gpt-6-1-sol",
	"gpt-6-luna",
	"gpt-5-6-luna",
	"gemini-3-8-flash",
];
const WARP_MODELS = [
	"gpt-6-astra",
	"gpt-6-1-sol",
	"gpt-6-1-terra",
	"gpt-6-luna",
	"gpt-5-6-luna",
	"claude-opus-5-5",
	"claude-sonnet-5-5",
	"claude-haiku-5-5",
	"claude-fable-5-2",
	"gemini-4-argon",
	"gemini-3-8-flash",
	"grok-4-7",
	"glm-5-3",
	"glm-5-3-flash",
	"kimi-k3",
	"minimax-m3",
	"qwen3-8-max",
];

const CLAUDE_CODE = {
	lab: "anthropic",
	vendor: "Claude Code",
	usagePromotion: CLAUDE_HOLIDAY_2026,
};
const CODEX = { lab: "openai", vendor: "Codex", families: OPENAI };
const GO = {
	lab: "opencode",
	vendor: "OpenCode Go",
	families: OPENCODE_GO,
	// Max effort on Muse Spark is only served by Meta's own API.
	maxEffortByFamily: { "muse-spark-1-3": "xhigh", "muse-spark-1-2": "xhigh" },
} as const;
const COPILOT = { lab: "github", vendor: "Copilot" };
const OLLAMA = { lab: "ollama", vendor: "Ollama", families: OLLAMA_CLOUD };
const JETBRAINS = {
	lab: "jetbrains",
	vendor: "JetBrains AI",
	families: JETBRAINS_AI,
};
const WARP = { lab: "warp", vendor: "Warp", families: WARP_MODELS };
const MIMO = {
	lab: "xiaomi",
	vendor: "MiMo",
	families: ["mimo-v2-6-pro", "mimo-v2-6-flash"],
};
const ZAI = {
	lab: "zai",
	vendor: "GLM Coding Plan",
	families: ["glm-5-3", "glm-5-3-flash"],
};
/** Google AI Pro, and Ultra at "5x" and "20x higher usage limits vs. AI Pro".
 * Paid Pro and Ultra serve the same models; Argon and 3.8 Flash are
 * Enterprise-only (antigravity.google/docs/models, 2026-12-20). */
const GOOGLE = {
	lab: "google",
	vendor: "Antigravity",
	minEffortByFamily: { "gemini-helium": "low" } as const,
};
const GOOGLE_FAMILIES = [
	"gemini-4-carbon",
	"gemini-4-neon",
	"gemini-4-hydrogen",
	"gemini-helium",
	"claude-sonnet-5-5",
	"claude-opus-5-5",
];
/** Google AI Pro at a deal price: the same plan, so Pro's usage. */
const GOOGLE_PRO_DEAL_ENTRY: PlanEntry = {
	...GOOGLE,
	families: GOOGLE_FAMILIES,
	cap: reportedMultiple(GOOGLE_PRO_DEAL),
};
const KIMI_PLUS = ["kimi-k3", "kimi-k3-1-pro"];
/** Pro and up add K2.7 Code HighSpeed. */
const KIMI = {
	lab: "kimi",
	vendor: "Kimi Code",
	families: [...KIMI_PLUS, "kimi-k2-7-code"],
};
/** M Plan Go, Explore "3x Go usage" and Build "7.5x Go usage". No tier is
 * measured, so all three ship unmeasured until one is. */
const MINIMAX = {
	lab: "minimax",
	vendor: "MiniMax Code",
	families: ["minimax-m3-1-flash"],
};
/** The pool covers Grok models only; third-party models bill at API list
 * price, so they are not part of the plan. Premium, Super and Ultra give
 * "4x", "15x" and "50x more usage compared to Plus", but no tier is measured,
 * so all four ship unmeasured until one is. */
const X = { lab: "xai", vendor: "Cursor and Grok", families: ["grok-4-7"] };
const claudeTier = (times: number) => tierLadder(CLAUDE_ULTRA, times);
/** Wonder Full, on Power and Maximum, isn't sold on the API, so it has no
 * list price to value. Ember isn't on the plan page, but Muse Code serves it. */
const MUSE = {
	lab: "meta",
	vendor: "Muse Code",
	families: ["muse-wonder", "muse-spark-1-3", "muse-ember-1-1", "muse-ember"],
};
const museTier = (times: number) => tierLadder(MUSE_EVERYDAY, times);

/** Each plan's families, how it is grouped and labelled, and its cap source. */
export const PLAN_FAMILIES: Record<string, PlanEntry> = {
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
		...ZAI,
		shortLabel: "GLM Coding Lite",
		cap: weeklyCredits(zai(10_000)),
	},
	"zai-glm-coding-pro": {
		...ZAI,
		shortLabel: "GLM Coding Pro",
		cap: weeklyCredits(zai(60_000)),
	},
	"zai-glm-coding-max": {
		...ZAI,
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
};

/** Every family some plan covers: the families the importers must find. */
export const COVERED_FAMILIES: ReadonlySet<string> = new Set(
	Object.values(PLAN_FAMILIES).flatMap((plan) => plan.families),
);
