// The AA and slopalytics points the catalog merge tests share.

import { Effect } from "effect";
import type { AaModel, TaskCost } from "./aa-site";
import { mergeCatalog as mergeCatalogEffect, type SlopaPoint } from "./catalog";

export function mergeCatalog(...args: Parameters<typeof mergeCatalogEffect>) {
	return Effect.runSync(mergeCatalogEffect(...args));
}

export const AA = {
	release: "claude-opus-5-5",
	effort: "max",
	releaseDate: "2026-09-22",
	creator: { slug: "anthropic", name: "Anthropic" },
	intelligenceIndex: 58.4,
	price1mInputTokens: 4,
	price1mOutputTokens: 20,
} satisfies Omit<AaModel, "slug" | "name">;

export function aaModel(
	slug: string,
	name: string,
	extra: Partial<AaModel> = {},
): AaModel {
	return { ...AA, slug, name, ...extra };
}

export function point(extra: Partial<SlopaPoint> = {}): SlopaPoint {
	return {
		id: "claude-opus-5-5",
		family: "claude-opus-5-5",
		name: "Claude Opus 5.5",
		variant: "Claude Opus 5.5",
		lab: "anthropic",
		labName: "Anthropic",
		released: "2026-09-22",
		open: false,
		deprecated: false,
		effort: "max",
		effortLabel: "max",
		effortOrder: 60,
		score: 58.41,
		costPerTaskUsd: 10.03641,
		tokensPerTask: 173313,
		secondsPerTask: 1445.4,
		inputPricePerMTokUsd: 4,
		outputPricePerMTokUsd: 20,
		...extra,
	};
}

export const CLAUDE = aaModel(
	"claude-opus-5-5",
	"Claude Opus 5.5 (Max, Default Fallback)",
);

export const NO_SITE_COSTS = new Map<string, TaskCost>();

/** No shipped dataset: every score gap is checked afresh. */
export const NONE_ACCEPTED: SlopaPoint[] = [];

export const SITE_COST: TaskCost = {
	costPerTaskUsd: 0.58331,
	tokensPerTask: 134205,
	secondsPerTask: 1620.9,
};

export const DEEPSEEK_AA = [
	aaModel("deepseek-v4-1-flash-1017", "DeepSeek V4.1 Flash 1017 (Max)", {
		release: "deepseek-v4-1-flash-1017",
		intelligenceIndex: 32.5,
		price1mInputTokens: 0.3,
		price1mOutputTokens: 1.2,
	}),
	aaModel(
		"deepseek-v4-1-flash-1017-non-reasoning",
		"DeepSeek V4.1 Flash 1017 (Non-reasoning)",
		{
			release: "deepseek-v4-1-flash-1017",
			effort: "none",
			intelligenceIndex: 18.5,
			price1mInputTokens: 0.3,
			price1mOutputTokens: 1.2,
		},
	),
	aaModel(
		"deepseek-v4-1-flash-non-reasoning",
		"DeepSeek V4.1 Flash (Non-reasoning)",
		{
			release: "deepseek-v4-1-flash",
			effort: "none",
			intelligenceIndex: null,
			price1mInputTokens: 0.3,
			price1mOutputTokens: 1.2,
		},
	),
];

export const DEEPSEEK_SLOPA = [
	point({
		id: "deepseek-v4-1-flash-1017",
		family: "deepseek-v4-1-flash-1017",
		name: "DeepSeek V4.1 Flash 1017",
		variant: "DeepSeek V4.1 Flash 1017",
		effort: "max",
		effortLabel: "max",
		effortOrder: 60,
		score: 32.49,
	}),
	point({
		id: "deepseek-v4-1-flash-non-reasoning",
		family: "deepseek-v4-1-flash",
		effort: "none",
		effortLabel: "Non-reasoning",
		effortOrder: 0,
		score: null,
		costPerTaskUsd: null,
		tokensPerTask: null,
	}),
];

export const covered = new Set(["claude-opus-5-5", "deepseek-v4-1-flash-1017"]);
