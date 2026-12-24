import { describe, expect, it } from "vite-plus/test";
import {
	mergeCatalog,
	aaModel,
	point,
	CLAUDE,
	NO_SITE_COSTS,
	NONE_ACCEPTED,
	SITE_COST,
} from "./catalog-test-fixtures";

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

describe("mergeCatalog slug pairs", () => {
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
});

describe("mergeCatalog historical scores", () => {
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
});

describe("mergeCatalog release identity", () => {
	it("does not transfer acceptance to the release inheriting a slug", () => {
		const recycled = { ...STEP_5, intelligenceIndex: 28.5162 };
		expect(() =>
			mergeCatalog(
				[recycled],
				[{ ...previewPoint, family: "step-5", name: "Step 5", score: 29.1 }],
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
});

describe("mergeCatalog ambiguous places", () => {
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
});

describe("mergeCatalog release prefixes", () => {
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
