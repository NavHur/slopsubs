// Data snapshots for the change summary tests.

import { Schema } from "effect";
import type { DataSnapshot } from "./data-changes";
import type { BenchmarkPoint, FamilyId, Plan } from "./model";
import { familyId, planId } from "./test-ids";

export const astra = familyId("gpt-6-astra");
export const argon = familyId("gemini-4-argon");

export function point(
	family: FamilyId,
	overrides: Partial<BenchmarkPoint> = {},
): BenchmarkPoint {
	return {
		id: `${family}-high`,
		family,
		name: family === astra ? "GPT-6 Astra" : "Gemini 4 Argon",
		lab: "lab",
		labName: "Lab",
		deprecated: false,
		effort: "high",
		effortLabel: "High",
		effortOrder: 60,
		score: 70,
		costPerTaskUsd: 1,
		tokensPerTask: 1000,
		secondsPerTask: 10,
		inputPricePerMTokUsd: 2,
		outputPricePerMTokUsd: 10,
		...overrides,
	};
}

export function plan(apiUsdPerWeek: number): Plan {
	return {
		id: planId("chatgpt-pro-200"),
		vendor: "Codex",
		lab: "openai",
		label: "Pro",
		monthlyPriceUsd: 200,
		harnesses: ["Codex"],
		families: [astra],
		limits: "weekly cap",
		allowanceKind: "rate-window",
		includedApiCreditUsd: 0,
		thirdPartyHarnessAllowed: false,
		confidence: "primary",
		sourceUrl: "https://example.com/pricing",
		reportedCap: {
			weeklyCapApiUsdByFamily: { [astra]: apiUsdPerWeek },
			by: "Theo",
			url: "https://example.com/theo",
			basis: "estimate",
		},
		publishedAllowance: null,
		weeklyShareByFamily: {},
		maxEffortByFamily: {},
		promotionByFamily: {},
	};
}

export type SnapshotInput = {
	fetchedAt?: string;
	catalog?: BenchmarkPoint[];
	shipped?: BenchmarkPoint[];
	weeklyCapApiUsd?: number;
	/** Fields the importer writes to each catalog model that the schema drops. */
	unparsedModelFields?: Record<string, string>;
	/** The gdp-pdf board's points, when they differ from `shipped`. */
	gdpPdf?: BenchmarkPoint[];
};

export const asWritten = Schema.decodeUnknownSync(Schema.Json);

const NO_EVALS = { source: "AA", taskCounts: {}, evals: [], rows: [] };

export function snapshot({
	fetchedAt = "2026-11-10T00:00:00.000Z",
	catalog = [point(astra), point(argon)],
	shipped = [point(astra)],
	weeklyCapApiUsd = 1000,
	unparsedModelFields = {},
	gdpPdf = shipped,
}: SnapshotInput = {}): DataSnapshot {
	const board = { fetchedAt, models: shipped };
	const benchmarks = { fetchedAt, source: "AA", frontier: {}, models: catalog };
	const aaEvals = { fetchedAt, ...NO_EVALS };
	const frontierCode = { fetchedAt, source: "Cognition", rows: [] };
	const plans = [plan(weeklyCapApiUsd)];
	const chart = {
		frontier: {},
		leaderboards: {
			intelligence: board,
			frontiercode: { fetchedAt, models: [] },
			"aa-briefcase": board,
			"automationbench-aa": board,
			"terminalbench-4-1": board,
			"frontiercode-2-0": board,
			omniscience: board,
			"gdp-pdf": { fetchedAt, models: gdpPdf },
			"hle-diamond": board,
			frontierphysics: board,
			"terminal-bench-science": board,
		},
	};
	return {
		benchmarks,
		aaEvals,
		frontierCode,
		chart,
		plans,
		samples: [],
		raw: {
			benchmarks: asWritten({
				...benchmarks,
				models: catalog.map((m) => ({ ...m, ...unparsedModelFields })),
			}),
			aaEvals: asWritten(aaEvals),
			frontierCode: asWritten(frontierCode),
			chart: asWritten(chart),
			plans: asWritten(plans),
		},
	};
}
