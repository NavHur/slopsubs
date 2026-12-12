import { Effect } from "effect";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import type { AaModel, TaskCost } from "./aa-site";
import {
	mergeCatalog as mergeCatalogEffect,
	type SlopaPoint,
	slopaPoint,
	SlopalyticsDataset,
} from "./catalog";

const mergeCatalog = (...args: Parameters<typeof mergeCatalogEffect>) =>
	Effect.runSync(mergeCatalogEffect(...args));

const AA = {
	release: "claude-opus-5-5",
	effort: "max",
	releaseDate: "2026-09-22",
	creator: { slug: "anthropic", name: "Anthropic" },
	intelligenceIndex: 58.4,
	price1mInputTokens: 4,
	price1mOutputTokens: 20,
} satisfies Omit<AaModel, "slug" | "name">;

function aaModel(
	slug: string,
	name: string,
	extra: Partial<AaModel> = {},
): AaModel {
	return { ...AA, slug, name, ...extra };
}

function point(extra: Partial<SlopaPoint> = {}): SlopaPoint {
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

const CLAUDE = aaModel(
	"claude-opus-5-5",
	"Claude Opus 5.5 (Max, Default Fallback)",
);

const NO_SITE_COSTS = new Map<string, TaskCost>();

/** No shipped dataset: every score gap is checked afresh. */
const NONE_ACCEPTED: SlopaPoint[] = [];

const SITE_COST: TaskCost = {
	costPerTaskUsd: 0.58331,
	tokensPerTask: 134205,
	secondsPerTask: 1620.9,
};

const DEEPSEEK_AA = [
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

const DEEPSEEK_SLOPA = [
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

describe("mergeCatalog", () => {
	const covered = new Set(["claude-opus-5-5", "deepseek-v4-1-flash-1017"]);

	it("takes AA's score, price and release date", () => {
		const merged = mergeCatalog([CLAUDE], [point()], {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models[0]).toMatchObject({
			score: 58.4,
			inputPricePerMTokUsd: 4,
			outputPricePerMTokUsd: 20,
			released: "2026-09-22",
			costPerTaskUsd: 10.03641,
			tokensPerTask: 173313,
		});
		expect(merged.warnings).toEqual([]);
	});

	it("keeps slopalytics' cost and warns when a price moved", () => {
		const merged = mergeCatalog(
			[
				aaModel("gemini-4-argon", "Gemini 4 Argon (High)", {
					release: "gemini-4-argon",
					effort: "high",
					intelligenceIndex: 50.4,
					price1mInputTokens: 4,
					price1mOutputTokens: 20,
				}),
			],
			[
				point({
					id: "gemini-4-argon",
					family: "gemini-4-argon",
					effort: "high",
					score: 50.41,
					inputPricePerMTokUsd: 2,
					outputPricePerMTokUsd: 10,
				}),
			],
			{
				coveredFamilies: new Set(["gemini-4-argon"]),
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			},
		);
		expect(merged.models[0].inputPricePerMTokUsd).toBe(4);
		expect(merged.models[0].costPerTaskUsd).toBe(10.03641);
		expect(merged.warnings).toHaveLength(2);
	});

	it("ignores a price gap too small to move the chart", () => {
		const merged = mergeCatalog(
			[
				aaModel("claude-opus-5-5", "Claude Opus 5.5 (Max)", {
					price1mInputTokens: 4.0004,
					price1mOutputTokens: 20,
				}),
			],
			[point()],
			{
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			},
		);
		expect(merged.warnings).toEqual([]);
	});

	it("refuses a score the two sources disagree on", () => {
		expect(() =>
			mergeCatalog([CLAUDE], [point({ score: 59.2 })], {
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			}),
		).toThrow(/AA index 58.4, slopalytics 59.2/);
	});

	it("accepts a published regrade as a warning", () => {
		const merged = mergeCatalog([CLAUDE], [point({ score: 59.2 })], {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: NONE_ACCEPTED,
			allowScoreDrift: true,
		});
		expect(merged.models[0].score).toBe(58.4);
		expect(merged.warnings).toEqual([
			"claude-opus-5-5: AA regraded 59.2 to 58.4; using AA",
		]);
	});

	it("still refuses a score gap no regrade explains", () => {
		expect(() =>
			mergeCatalog([CLAUDE], [point({ score: 60.5 })], {
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
				allowScoreDrift: true,
			}),
		).toThrow(/AA index 58.4, slopalytics 60.5/);
	});

	it("keeps a regrade the shipped data accepted while slopalytics lags", () => {
		const merged = mergeCatalog([CLAUDE], [point({ score: 59.2 })], {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: [point({ score: 58.4 })],
		});
		expect(merged.models[0].score).toBe(58.4);
		expect(merged.warnings).toEqual([
			"claude-opus-5-5: slopalytics still scores 59.2; keeping AA's accepted 58.4",
		]);
	});

	it("refuses an AA score that moved away from the shipped one", () => {
		expect(() =>
			mergeCatalog([CLAUDE], [point({ score: 59.2 })], {
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: [point({ score: 59.2 })],
			}),
		).toThrow(/AA index 58.4, slopalytics 59.2/);
	});

	it("refuses an accepted AA score when slopalytics is far from it", () => {
		expect(() =>
			mergeCatalog([CLAUDE], [point({ score: 61.2 })], {
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: [point({ score: 58.4 })],
			}),
		).toThrow(/AA index 58.4, slopalytics 61.2/);
	});

	it("keeps the shipped score when AA's full-precision index rounds to it", () => {
		const merged = mergeCatalog(
			[aaModel(CLAUDE.slug, CLAUDE.name, { intelligenceIndex: 64.7712 })],
			[point({ score: 64.56 })],
			{
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: [point({ score: 64.77 })],
			},
		);
		expect(merged.models[0].score).toBe(64.77);
		expect(merged.warnings).toEqual([
			"claude-opus-5-5: slopalytics still scores 64.56; keeping AA's accepted 64.77",
		]);
	});

	it("refuses an AA score a new decimal away from the shipped one", () => {
		const options = {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: [point({ score: 64.77 })],
		};
		const aa = [
			aaModel(CLAUDE.slug, CLAUDE.name, { intelligenceIndex: 64.82 }),
		];
		expect(() => mergeCatalog(aa, [point({ score: 64.56 })], options)).toThrow(
			/AA index 64.82, slopalytics 64.56/,
		);

		const merged = mergeCatalog(aa, [point({ score: 64.56 })], {
			...options,
			allowScoreDrift: true,
		});
		expect(merged.models[0].score).toBe(64.82);
		expect(merged.warnings).toEqual([
			"claude-opus-5-5: AA regraded 64.56 to 64.82; using AA",
		]);
	});

	it("takes AA's score with a warning when no plan covers the point", () => {
		// Muse Wonder Full joined AA's default chart selection on 2026-12-01 at
		// 49.93 while slopalytics' 2026-11-18 bundle still scored it 50.08.
		const merged = mergeCatalog([CLAUDE], [point({ score: 60.5 })], {
			coveredFamilies: new Set(),
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models[0].score).toBe(58.4);
		expect(merged.warnings).toEqual([
			"claude-opus-5-5: AA index 58.4, slopalytics 60.5; no plan covers it, so using AA",
		]);
	});

	it("leaves out a point AA does not list when no plan covers it", () => {
		const uncovered = point({ id: "a-x-k2", family: "a-x-k2", name: "A.X-K2" });
		const merged = mergeCatalog([CLAUDE], [point(), uncovered], {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models.map((model) => model.id)).toEqual(["claude-opus-5-5"]);
		expect(merged.unlisted).toEqual(["a-x-k2"]);
	});

	it("refuses a covered point AA does not list", () => {
		expect(() =>
			mergeCatalog([], [point()], {
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			}),
		).toThrow(/AA has no model for claude-opus-5-5/);
	});

	it("adds an AA-only point on a plan with no cost data", () => {
		const merged = mergeCatalog(DEEPSEEK_AA, DEEPSEEK_SLOPA, {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: NONE_ACCEPTED,
		});
		const added = merged.models.at(-1);
		expect(added).toMatchObject({
			id: "deepseek-v4-1-flash-1017-non-reasoning",
			family: "deepseek-v4-1-flash-1017",
			name: "DeepSeek V4.1 Flash 1017",
			effort: "none",
			effortLabel: "Non-reasoning",
			score: 18.5,
			costPerTaskUsd: null,
		});
		expect(merged.missingCost).toEqual([
			"deepseek-v4-1-flash-1017-non-reasoning",
		]);
	});

	it("fills a cost slopalytics lacks from AA's site", () => {
		const uncosted = point({
			costPerTaskUsd: null,
			tokensPerTask: null,
			secondsPerTask: null,
		});
		const merged = mergeCatalog([CLAUDE], [uncosted], {
			coveredFamilies: covered,
			siteCosts: new Map([["claude-opus-5-5", SITE_COST]]),
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models[0]).toMatchObject(SITE_COST);
	});

	it("keeps slopalytics' tokens and time when only its cost is missing", () => {
		const partial = point({
			costPerTaskUsd: null,
			tokensPerTask: 88476,
			secondsPerTask: null,
		});
		const merged = mergeCatalog([CLAUDE], [partial], {
			coveredFamilies: covered,
			siteCosts: new Map([
				["claude-opus-5-5", { ...SITE_COST, tokensPerTask: null }],
			]),
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models[0]).toMatchObject({
			costPerTaskUsd: SITE_COST.costPerTaskUsd,
			tokensPerTask: 88476,
			secondsPerTask: SITE_COST.secondsPerTask,
		});
	});

	it("prefers AA's site cost, tokens and time over slopalytics'", () => {
		const merged = mergeCatalog([CLAUDE], [point()], {
			coveredFamilies: covered,
			siteCosts: new Map([["claude-opus-5-5", SITE_COST]]),
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models[0]).toMatchObject(SITE_COST);
	});

	it("keeps slopalytics' time when AA's site lacks it", () => {
		const merged = mergeCatalog([CLAUDE], [point()], {
			coveredFamilies: covered,
			siteCosts: new Map([
				["claude-opus-5-5", { ...SITE_COST, secondsPerTask: null }],
			]),
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models[0]).toMatchObject({
			costPerTaskUsd: SITE_COST.costPerTaskUsd,
			tokensPerTask: SITE_COST.tokensPerTask,
			secondsPerTask: 1445.4,
		});
	});

	it("costs an AA-only point from AA's site, so it is not missing", () => {
		const merged = mergeCatalog(DEEPSEEK_AA, DEEPSEEK_SLOPA, {
			coveredFamilies: covered,
			siteCosts: new Map([
				["deepseek-v4-1-flash-1017-non-reasoning", SITE_COST],
			]),
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(merged.models.at(-1)).toMatchObject(SITE_COST);
		expect(merged.missingCost).toEqual([]);
	});

	it("leaves out an AA-only model no plan covers", () => {
		const merged = mergeCatalog(
			[
				CLAUDE,
				aaModel("gemini-4-carbon", "Gemini 4 Carbon (High)", {
					release: "gemini-4-carbon",
					effort: "high",
				}),
			],
			[point()],
			{
				coveredFamilies: covered,
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			},
		);
		expect(merged.models).toHaveLength(1);
		expect(merged.skipped).toEqual(["gemini-4-carbon"]);
	});

	it("labels AA-only Persistent above Max without a catalog entry", () => {
		const persistent = aaModel(
			"claude-opus-5-5-persistent",
			"Claude Opus 5.5 (Persistent)",
			{ effort: "persistent" },
		);
		const { models } = mergeCatalog([persistent], [], {
			coveredFamilies: covered,
			siteCosts: NO_SITE_COSTS,
			acceptedPoints: NONE_ACCEPTED,
		});
		expect(models[0]).toMatchObject({
			effortLabel: "persistent",
			effortOrder: 70,
		});
		expect(models[0].effortOrder).toBeGreaterThan(point().effortOrder);
	});

	it("refuses a covered AA-only model at an effort the catalog lacks", () => {
		expect(() =>
			mergeCatalog(
				[
					aaModel("claude-opus-5-5-turbo", "Claude Opus 5.5 (Turbo)", {
						effort: "turbo",
					}),
				],
				[],
				{
					coveredFamilies: covered,
					siteCosts: NO_SITE_COSTS,
					acceptedPoints: NONE_ACCEPTED,
				},
			),
		).toThrow(/No effort label for claude-opus-5-5-turbo's turbo/);
	});

	it("pairs a bare slug and its preview with their own AA records", () => {
		const merged = mergeCatalog(
			[
				aaModel("mistral-large-4", "Mistral Large 4 (High)", {
					release: "mistral-large-4",
					effort: "high",
					intelligenceIndex: 26.1,
					price1mInputTokens: 0.5,
					price1mOutputTokens: 1.5,
				}),
				aaModel("mistral-large-4-preview", "Mistral Large 4 Preview", {
					release: "mistral-large-4-preview",
					effort: "default",
					intelligenceIndex: 25.3,
					price1mInputTokens: 0.7,
					price1mOutputTokens: 2.1,
				}),
			],
			[
				point({
					id: "mistral-large-4",
					family: "mistral-large-4",
					effort: "high",
					score: 26.12,
				}),
				point({
					id: "mistral-large-4-preview",
					family: "mistral-large-4-preview",
					effort: "default",
					score: 25.29,
				}),
			],
			{
				coveredFamilies: new Set(["mistral-large-4"]),
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			},
		);
		const byId = new Map(merged.models.map((m) => [m.id, m]));
		expect(byId.get("mistral-large-4")?.score).toBe(26.1);
		expect(byId.get("mistral-large-4")?.inputPricePerMTokUsd).toBe(0.5);
		expect(byId.get("mistral-large-4-preview")?.score).toBe(25.3);
		expect(byId.get("mistral-large-4-preview")?.inputPricePerMTokUsd).toBe(0.7);
		expect(merged.skipped).toEqual([]);
	});
});

describe("mergeCatalog across releases sharing a slug", () => {
	// AA moved Preview to `step-5-preview` and gave `step-5` to the new release;
	// slopalytics still files Preview as `step-5`.
	const STEP_5 = aaModel("step-5", "Step 5", {
		release: "step-5",
		effort: "default",
		releaseDate: "2026-11-30",
		intelligenceIndex: 40.3986,
		price1mInputTokens: 2,
		price1mOutputTokens: 8,
	});
	const PREVIEW = aaModel("step-5-preview", "Step 5 Preview", {
		release: "step-5-preview",
		effort: "default",
		releaseDate: "2026-09-18",
		intelligenceIndex: 28.5162,
		price1mInputTokens: 1,
		price1mOutputTokens: 2.7,
	});
	const previewPoint = point({
		id: "step-5",
		family: "step-5-preview",
		name: "Step 5 Preview",
		effort: "default",
		score: 28.53,
		inputPricePerMTokUsd: 1,
		outputPricePerMTokUsd: 2.7,
	});
	const siteCosts = new Map([
		[
			"step-5",
			{ costPerTaskUsd: 2.53307, tokensPerTask: 53184, secondsPerTask: null },
		],
		["step-5-preview", SITE_COST],
	]);

	it("gives Preview its own release's figures and AA's slug", () => {
		const merged = mergeCatalog([STEP_5, PREVIEW], [previewPoint], {
			coveredFamilies: new Set(["step-5-preview"]),
			siteCosts,
			acceptedPoints: [previewPoint],
		});
		expect(merged.models).toEqual([
			expect.objectContaining({
				id: "step-5-preview",
				family: "step-5-preview",
				released: "2026-09-18",
				score: 28.52,
				inputPricePerMTokUsd: 1,
				...SITE_COST,
			}),
		]);
		expect(merged.skipped).toEqual(["step-5"]);
	});

	it("keeps an accepted score for the renamed Preview release", () => {
		const merged = mergeCatalog(
			[STEP_5, PREVIEW],
			[{ ...previewPoint, score: 29.1 }],
			{
				coveredFamilies: new Set(["step-5-preview"]),
				siteCosts,
				acceptedPoints: [{ ...previewPoint, score: 28.52 }],
			},
		);
		expect(merged.models[0]).toMatchObject({
			id: "step-5-preview",
			score: 28.52,
		});
		expect(merged.warnings).toEqual([
			"step-5-preview (slopalytics step-5): slopalytics still scores 29.1; keeping AA's accepted 28.52",
		]);
	});

	it.each([
		[29.1, 28.52],
		[28.52, 29.1],
	])(
		"does not accept conflicting historical scores %s and %s",
		(first, second) => {
			expect(() =>
				mergeCatalog([PREVIEW], [{ ...previewPoint, score: 29.1 }], {
					coveredFamilies: new Set(["step-5-preview"]),
					siteCosts,
					acceptedPoints: [
						{ ...previewPoint, score: first },
						{ ...previewPoint, id: "step-5-preview", score: second },
					],
				}),
			).toThrow(/AA index 28.5162, slopalytics 29.1/);
		},
	);

	it("does not transfer acceptance to the release inheriting a slug", () => {
		const recycled = { ...STEP_5, intelligenceIndex: 28.5162 };
		expect(() =>
			mergeCatalog(
				[recycled],
				[{ ...previewPoint, family: "step-5", score: 29.1 }],
				{
					coveredFamilies: new Set(["step-5"]),
					siteCosts,
					acceptedPoints: [{ ...previewPoint, score: 28.52 }],
				},
			),
		).toThrow(/AA index 28.5162, slopalytics 29.1/);
	});

	it("refuses two slopalytics aliases for the same AA model", () => {
		expect(() =>
			mergeCatalog(
				[PREVIEW],
				[previewPoint, { ...previewPoint, id: "step-5-preview" }],
				{
					coveredFamilies: new Set(["step-5-preview"]),
					siteCosts,
					acceptedPoints: NONE_ACCEPTED,
				},
			),
		).toThrow(
			/Slopalytics lists both step-5 and step-5-preview as step-5-preview@default/,
		);
	});

	it("refuses an ambiguous AA-only place even if uncovered", () => {
		expect(() =>
			mergeCatalog([PREVIEW, { ...PREVIEW, slug: "step-5-preview-2" }], [], {
				coveredFamilies: new Set(),
				siteCosts,
				acceptedPoints: NONE_ACCEPTED,
			}),
		).toThrow(
			/both step-5-preview and step-5-preview-2 as step-5-preview@default/,
		);
	});

	it("refuses Preview when AA lists only the other release's slug", () => {
		expect(() =>
			mergeCatalog([STEP_5], [previewPoint], {
				coveredFamilies: new Set(["step-5-preview"]),
				siteCosts,
				acceptedPoints: NONE_ACCEPTED,
			}),
		).toThrow(/AA has no model for step-5 .*nothing at step-5-preview@default/);
	});

	it("adds a covered release without taking in a release its slug prefixes", () => {
		const claude = {
			effort: "default" as const,
			effortLabel: "Default",
			effortOrder: 35,
		};
		const merged = mergeCatalog(
			[aaModel(CLAUDE.slug, CLAUDE.name, claude), STEP_5, PREVIEW],
			[point(claude)],
			{
				coveredFamilies: new Set(["step-5", "claude-opus-5-5"]),
				siteCosts,
				acceptedPoints: NONE_ACCEPTED,
			},
		);
		expect(merged.models.slice(1)).toEqual([
			expect.objectContaining({
				id: "step-5",
				family: "step-5",
				effort: "default",
				score: 40.4,
				costPerTaskUsd: 2.53307,
			}),
		]);
		expect(merged.skipped).toEqual(["step-5-preview"]);
	});

	it("refuses a place AA lists two models at", () => {
		const twin = { ...PREVIEW, slug: "step-5-preview-2" };
		expect(() =>
			mergeCatalog([PREVIEW, twin], [previewPoint], {
				coveredFamilies: new Set(["step-5-preview"]),
				siteCosts,
				acceptedPoints: NONE_ACCEPTED,
			}),
		).toThrow(
			/both step-5-preview and step-5-preview-2 as step-5-preview@default/,
		);
	});
});

describe("the Slopalytics bundle", () => {
	const raw = {
		...point(),
		inputPrice: 1,
		outputPrice: 5,
	};
	const decode = Schema.decodeUnknownSync(SlopalyticsDataset);

	it("keeps unpublished figures missing and rounds published numbers", () => {
		const {
			models: [model],
		} = decode({ models: [{ ...raw, cost: 0.0123456 }] });
		expect(slopaPoint(model)).toMatchObject({
			score: null,
			costPerTaskUsd: 0.01235,
			tokensPerTask: null,
		});
	});

	it("rejects a string masquerading as a task figure", () => {
		expect(() => decode({ models: [{ ...raw, tokens: "52" }] })).toThrow(
			Schema.SchemaError,
		);
	});
});
