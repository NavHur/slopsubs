// The models each vendor's plans serve, and what every plan from that vendor
// shares. plan-families.ts builds each plan from these.

import { GO_PRICING } from "./go-pricing.ts";

// Codex Plus and all Pro tiers retain earlier models alongside GPT-6.3 Astra
// (learn.chatgpt.com/docs/pricing, 2026-12-12).
export const OPENAI = [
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
export const CLAUDE = [
	"claude-opus-5-6",
	"claude-sonnet-5-6",
	"claude-haiku-5-5",
];
export const OPENCODE_GO = Object.keys(GO_PRICING.usageUsd);

// The benchmarked models each credit plan serves, from the vendors' model
// pages. A deprecated family stays while its vendor still names it.
/** Copilot's models on every plan; Pro+ and Max add the premium ones
 * (docs.github.com/en/copilot/get-started/plans, 2026-12-24). MAI Code 2 is
 * on every plan too, but AA has no score for it. */
export const COPILOT_PRO = [
	"claude-sonnet-5-6",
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
export const COPILOT_PREMIUM = [
	"claude-opus-5-6",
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
export const OLLAMA_CLOUD = [
	"glm-5-4",
	"glm-5-3",
	"glm-5-3-flash",
	"glm-5-2",
	"kimi-k3-1-pro",
	"kimi-k3",
	"kimi-k2-7-code",
	"deepseek-v4-1-flash",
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
	"tencent-hy4",
	"amazon-ergo",
	"reflection-beam",
	"inkling-2-small",
	"nemotron-3-5-super-vl",
];
export const JETBRAINS_AI = [
	"claude-opus-5-5",
	"claude-sonnet-5-5",
	"gpt-6-1-sol",
	"gpt-6-luna",
	"gpt-5-6-luna",
	"gemini-3-8-flash",
];
/** docs.warp.dev/agent-platform/capabilities/model-choice, 2026-12-24. */
export const WARP_MODELS = [
	"gpt-6-3-astra",
	"gpt-6-2-astra",
	"gpt-6-2-sol",
	"gpt-6-astra",
	"gpt-6-1-sol",
	"gpt-6-1-terra",
	"gpt-6-luna",
	"gpt-5-6-luna",
	"claude-opus-5-6",
	"claude-opus-5-5",
	"claude-sonnet-5-6",
	"claude-sonnet-5-5",
	"claude-haiku-5-5",
	"claude-fable-5-2",
	"gemini-4-carbon",
	"gemini-4-neon",
	"gemini-4-hydrogen",
	"gemini-4-argon",
	"gemini-3-8-flash",
	"grok-4-7",
	"glm-5-3",
	"glm-5-3-flash",
	"kimi-k3-1-pro",
	"kimi-k3",
	"deepseek-v4-1-flash",
	"minimax-m3",
	"qwen3-8-max",
];
export const CODEX = { lab: "openai", vendor: "Codex", families: OPENAI };
/** Go offers fewer efforts of these models than their labs do
 * (opencode.ai/inference/go/v1/models, 2026-12-24). */
export const GO = {
	lab: "opencode",
	vendor: "OpenCode Go",
	families: OPENCODE_GO,
	minEffortByFamily: { "kimi-k3": "max", "deepseek-v4-pro": "high" } as const,
};
export const COPILOT = { lab: "github", vendor: "Copilot" };
export const OLLAMA = {
	lab: "ollama",
	vendor: "Ollama",
	families: OLLAMA_CLOUD,
};
export const JETBRAINS = {
	lab: "jetbrains",
	vendor: "JetBrains AI",
	families: JETBRAINS_AI,
};
/** Warp's effort-specific model IDs run from low to max, and stop at xhigh on
 * GPT-6.1 Terra and GPT-5.6 Luna (the page above). */
export const WARP = {
	lab: "warp",
	vendor: "Warp",
	families: WARP_MODELS,
	minEffortByFamily: {
		"gpt-6-1-terra": "low",
		"gpt-6-luna": "low",
		"gpt-5-6-luna": "low",
	} as const,
	maxEffortByFamily: {
		"gpt-6-3-astra": "max",
		"gpt-6-1-terra": "xhigh",
		"gpt-5-6-luna": "xhigh",
	} as const,
};
export const MIMO = {
	lab: "xiaomi",
	vendor: "MiMo",
	families: ["mimo-v2-6-pro", "mimo-v2-6-flash"],
};
export const ZAI = {
	lab: "zai",
	vendor: "GLM Coding Plan",
	families: ["glm-5-4", "glm-5-3", "glm-5-3-flash"],
};
/** Google AI Pro, and Ultra at "5x" and "20x higher usage limits vs. AI Pro".
 * Paid Pro and Ultra serve the same models; Argon and 3.8 Flash are
 * Enterprise-only (antigravity.google/docs/models, 2026-12-20). */
export const GOOGLE = {
	lab: "google",
	vendor: "Antigravity",
	minEffortByFamily: { "gemini-helium": "low" } as const,
};
export const GOOGLE_FAMILIES = [
	"gemini-4-carbon",
	"gemini-4-neon",
	"gemini-4-hydrogen",
	"gemini-helium",
	"claude-sonnet-5-5",
	"claude-opus-5-5",
];
export const KIMI_PLUS = ["kimi-k3", "kimi-k3-1-pro", "kimi-k3-2-flash"];
/** Pro and up add K2.7 Code HighSpeed. */
export const KIMI = {
	lab: "kimi",
	vendor: "Kimi Code",
	families: [...KIMI_PLUS, "kimi-k2-7-code"],
};
/** M Plan Go, Explore "3x Go usage" and Build "7.5x Go usage". No tier is
 * measured, so all three ship unmeasured until one is. */
export const MINIMAX = {
	lab: "minimax",
	vendor: "MiniMax Code",
	families: ["minimax-m3-1-flash"],
};
/** The pool covers Grok models only; third-party models bill at API list
 * price, so they are not part of the plan. Premium, Super and Ultra give
 * "4x", "15x" and "50x more usage compared to Plus", but no tier is measured,
 * so all four ship unmeasured until one is. */
export const X = {
	lab: "xai",
	vendor: "Cursor and Grok",
	families: ["grok-4-7"],
};
/** Wonder Full, on Power and Maximum, isn't sold on the API, so it has no
 * list price to value. Ember isn't on the plan page, but Muse Code serves it. */
export const MUSE = {
	lab: "meta",
	vendor: "Muse Code",
	families: ["muse-wonder", "muse-spark-1-3", "muse-ember-1-1", "muse-ember"],
};
