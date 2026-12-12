import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { modelRecord, pageOf, scoredRecord, SONNET } from "./aa-test-pages";
import { importBenchmarks as importBenchmarksEffect } from "./benchmark-import";

const importBenchmarks = (...args: Parameters<typeof importBenchmarksEffect>) =>
	Effect.runSync(importBenchmarksEffect(...args));

const FAMILY = SONNET.slug;

/** A slopalytics catalog point as its bundle lays it out. */
function wirePoint(over: Record<string, unknown> = {}) {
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

const predecessor = '"gpt-6-2-astra":{tier:"Medium",color:"#abc"}';
const successor = '"gpt-6-3-astra":{tier:"Small",color:"#def"}';

function bundleOf(points: object[], astra: string[]) {
	const catalog = JSON.stringify(points);
	const sonnet = `"${FAMILY}":{tier:"Large",color:"#d97757"}`;
	const frontier = [...astra, sonnet].join(",");
	return `var a=1;const c={fetchedAt:"2026-12-01",models:${catalog}};const f={${frontier}};`;
}

type Inputs = {
	astra?: string[];
	points?: object[];
	records?: object[];
	shipped?: Parameters<typeof importBenchmarks>[0]["shipped"];
	allowMissingCost?: boolean;
};

function run({
	astra = [predecessor],
	points = [wirePoint()],
	records = [modelRecord()],
	shipped = [],
	allowMissingCost = false,
}: Inputs = {}) {
	return importBenchmarks({
		bundle: bundleOf(points, astra),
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

	it("retires the mapping when the frontier already names the successor", () => {
		expect(() => run({ astra: [predecessor, successor] })).toThrow(
			expect.objectContaining({
				_tag: "FrontierMovedOn",
				message: expect.stringMatching(
					/gpt-6-3-astra.*delete FRONTIER_SUCCESSORS/,
				),
			}),
		);
	});

	it("requires a tier and colour decision when neither family remains", () => {
		expect(() => run({ astra: [] })).toThrow(
			expect.objectContaining({
				_tag: "FrontierMovedOn",
				message: expect.stringMatching(
					/neither gpt-6-2-astra nor gpt-6-3-astra.*tier and colour/,
				),
			}),
		);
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
