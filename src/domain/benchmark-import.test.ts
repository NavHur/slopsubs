import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { modelRecord, pageOf, scoredRecord, SONNET } from "./aa-test-pages";
import {
	V5_0_SLOPALYTICS_SOURCE_HASH,
	importBenchmarks as importBenchmarksEffect,
} from "./benchmark-import";

function importBenchmarks(...args: Parameters<typeof importBenchmarksEffect>) {
	return Effect.runSync(importBenchmarksEffect(...args));
}

const FAMILY = SONNET.slug;

/** A slopalytics catalog point as its bundle lays it out. */
function wirePoint(over: Record<string, string | number | boolean> = {}) {
	return {
		id: FAMILY,
		family: FAMILY,
		name: "Claude Sonnet 5.5",
		variant: "Claude Sonnet 5.5",
		lab: "anthropic",
		labName: "Anthropic",
		released: "2026-10-23",
		open: false,
		deprecated: false,
		effort: "max",
		effortLabel: "Max",
		effortOrder: 60,
		intelligence: 30,
		cost: 9,
		tokens: 250000,
		time: 1800,
		inputPrice: 3,
		outputPrice: 15,
		...over,
	};
}

function bundleOf(points: object[], sourceHash: string) {
	const catalog = JSON.stringify(points);
	const astra = '"gpt-6-3-astra":{tier:"Medium",color:"#abc"}';
	const sonnet = `"${FAMILY}":{tier:"Large",color:"#d97757"}`;
	const frontier = [astra, sonnet].join(",");
	return `var a=1;const c={fetchedAt:"2026-12-01",sourceHash:"${sourceHash}",models:${catalog}};const f={${frontier}};`;
}

type Inputs = {
	sourceHash?: string;
	points?: object[];
	records?: object[];
	shipped?: Parameters<typeof importBenchmarks>[0]["shipped"];
	allowMissingCost?: boolean;
};

function run({
	sourceHash = "current",
	points = [wirePoint()],
	records = [modelRecord()],
	shipped = [],
	allowMissingCost = false,
}: Inputs = {}) {
	return importBenchmarks({
		bundle: bundleOf(points, sourceHash),
		modelPages: [pageOf(records)],
		shipped,
		coveredFamilies: new Set([FAMILY]),
		allowScoreDrift: false,
		allowMissingCost,
	});
}

describe("importBenchmarks", () => {
	it("writes slopalytics' point with AA's slug, score, prices, release and cost", () => {
		const { models, frontier, warnings } = run({
			records: [{ ...modelRecord(), name: "Claude Sonnet 5.5 (Max)" }],
			points: [
				wirePoint({
					id: "sonnet-slopa",
					released: "2026-10-24",
					intelligence: 30.02,
					inputPrice: 4,
					outputPrice: 16,
				}),
			],
		});
		expect(models).toEqual([
			expect.objectContaining({
				id: FAMILY,
				family: FAMILY,
				effort: "max",
				score: 30,
				released: "2026-10-23",
				inputPricePerMTokUsd: 3,
				outputPricePerMTokUsd: 15,
				costPerTaskUsd: Number(SONNET.totalCost.toFixed(5)),
			}),
		]);
		expect(Object.keys(frontier)).toEqual(["gpt-6-3-astra", FAMILY]);
		expect(frontier).toEqual({
			"gpt-6-3-astra": { tier: "Medium", color: "#abc" },
			[FAMILY]: { tier: "Large", color: "#d97757" },
		});
		expect(warnings).toEqual([
			`${FAMILY} (slopalytics sonnet-slopa): input $4/MTok on slopalytics, $3 on AA; using AA`,
			`${FAMILY} (slopalytics sonnet-slopa): output $16/MTok on slopalytics, $15 on AA; using AA`,
		]);
	});

	it.each([26, null])(
		"takes AA v5.1 score %s over the Dec 16 v5.0 snapshot only",
		(intelligenceIndex) => {
			const records = [{ ...modelRecord(), intelligenceIndex }];

			expect(
				run({ records, sourceHash: V5_0_SLOPALYTICS_SOURCE_HASH }).models[0]
					?.score,
			).toBe(intelligenceIndex);
			expect(() => run({ records })).toThrow(/AA index|AA has no index/);
		},
	);
});

describe("importBenchmarks missing figures", () => {
	it("keeps AA time and tokens when only cost is missing", () => {
		const records = [{ ...modelRecord(), intelligenceIndexCostPerTask: null }];
		for (const [sourceHash, costPerTaskUsd] of [
			[V5_0_SLOPALYTICS_SOURCE_HASH, null],
			["current", 9],
		] as const)
			expect(run({ records, sourceHash }).models[0]).toMatchObject({
				costPerTaskUsd,
				tokensPerTask: 285387,
				secondsPerTask: 1995.3,
			});
	});
	it("does not fill missing v5.1 figures with v5.0 costs, time or tokens", () => {
		const records = [
			{
				...modelRecord(),
				intelligenceIndexCostPerTask: null,
				intelligenceIndexOutputTokensPerTask: null,
				intelligenceIndexTimePerTask: null,
			},
		];

		expect(
			run({ records, sourceHash: V5_0_SLOPALYTICS_SOURCE_HASH }).models[0],
		).toMatchObject({
			costPerTaskUsd: null,
			tokensPerTask: null,
			secondsPerTask: null,
		});
		expect(run({ records }).models[0]).toMatchObject({
			costPerTaskUsd: 9,
			tokensPerTask: 250000,
			secondsPerTask: 1800,
		});
	});

	it("keeps an AA score the shipped dataset accepted while slopalytics lags", () => {
		const lagging = [wirePoint({ intelligence: 29.5 })];
		const shipped = [{ family: FAMILY, effort: "max" as const, score: 30 }];
		const { models, warnings } = run({ points: lagging, shipped });
		expect(models[0]?.score).toBe(30);
		expect(warnings).toEqual([
			`${FAMILY}: slopalytics still scores 29.5; keeping AA's accepted 30`,
		]);
		expect(() => run({ points: lagging })).toThrow(
			/AA index 30, slopalytics 29.5/,
		);
	});
});

describe("importBenchmarks AA-only points", () => {
	it("fills a family's one reasoning row with the AA record that names no effort", () => {
		const unnamed = { ...modelRecord(), effort: null };
		const { models } = run({ records: [unnamed] });
		expect(models.map((m) => [m.id, m.effort])).toEqual([[FAMILY, "max"]]);
	});

	it("stops on an AA-only point with no cost unless told to publish it", () => {
		const uncosted = scoredRecord(
			{ release: FAMILY, effort: "high", score: 0.5 },
			1,
		);
		const records = [modelRecord(), uncosted];
		// An uncovered family's point gives the high effort its label.
		const points = [
			wirePoint(),
			wirePoint({
				id: "other-high",
				family: "other",
				effort: "high",
				effortLabel: "High",
				effortOrder: 40,
			}),
		];
		const priceOnly = run({
			points,
			records: [modelRecord(), { ...uncosted, intelligenceIndex: null }],
		});
		expect(priceOnly.models.at(-1)).toMatchObject({
			effort: "high",
			score: null,
			costPerTaskUsd: null,
		});
		expect(() => run({ points, records })).toThrow(
			/AA lists claude-sonnet-5-5-high with no cost data/,
		);
		const { missingCost, models } = run({
			points,
			records,
			allowMissingCost: true,
		});
		expect(missingCost).toEqual(["claude-sonnet-5-5-high"]);
		expect(models.map((m) => m.effort)).toEqual(["max", "high"]);
	});
});
