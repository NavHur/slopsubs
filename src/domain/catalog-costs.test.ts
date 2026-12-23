import { describe, expect, it } from "vite-plus/test";
import {
	mergeCatalog,
	aaModel,
	point,
	CLAUDE,
	NO_SITE_COSTS,
	NONE_ACCEPTED,
	SITE_COST,
	DEEPSEEK_AA,
	DEEPSEEK_SLOPA,
	covered,
} from "./catalog-test-fixtures";

describe("mergeCatalog unlisted points", () => {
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
});

describe("mergeCatalog costs", () => {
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
});

describe("mergeCatalog partial costs", () => {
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
});

describe("mergeCatalog AA-only points", () => {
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
});

describe("mergeCatalog AA-only labels", () => {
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
});

describe("mergeCatalog unknown efforts", () => {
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
});
