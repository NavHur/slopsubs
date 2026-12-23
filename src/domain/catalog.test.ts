import { describe, expect, it } from "vite-plus/test";
import {
	mergeCatalog,
	aaModel,
	point,
	CLAUDE,
	NO_SITE_COSTS,
	NONE_ACCEPTED,
	covered,
} from "./catalog-test-fixtures";

describe("mergeCatalog", () => {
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
});

describe("mergeCatalog prices", () => {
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
});

describe("mergeCatalog small price gaps", () => {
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
});

describe("mergeCatalog score gaps", () => {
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
});

describe("mergeCatalog regrades", () => {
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
});

describe("mergeCatalog accepted scores", () => {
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
});

describe("mergeCatalog rounding", () => {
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
});

describe("mergeCatalog coverage", () => {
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
});
