import { readFileSync } from "node:fs";
import { Effect, Schema } from "effect";
import {
	type AaEvalsDataset,
	AaEvalsDatasetSchema,
	type ChartData,
	ChartDataSchema,
} from "../src/domain/model.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { compareTexts } from "./data-snapshot.ts";

function read(file: string) {
	return readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8");
}
export const texts = {
	benchmarks: read("benchmarks.json"),
	aaEvals: read("aa-evals.json"),
	frontierCode: read("frontiercode.json"),
	chart: read("chart-benchmarks.json"),
	plans: read("plans.json"),
	samples: read("samples.json"),
};
export function compare(base: typeof texts, current: typeof texts) {
	return Effect.runPromise(compareTexts("origin/main", base, current));
}

export const readChart = Schema.decodeUnknownSync(
	Schema.fromJsonString(ChartDataSchema),
);
export const readAaEvals = Schema.decodeUnknownSync(
	Schema.fromJsonString(AaEvalsDatasetSchema),
);

/** `chart` with the AA Briefcase board's models replaced. */
export function withBriefcaseModels(
	chart: ChartData,
	models: ChartData["leaderboards"]["aa-briefcase"]["models"],
) {
	const board = chart.leaderboards["aa-briefcase"];
	return {
		...chart,
		leaderboards: {
			...chart.leaderboards,
			"aa-briefcase": { ...board, models },
		},
	};
}

export type Rated = { family: string; effort: string };

function isRating(row: AaEvalsDataset["rows"][number], point: Rated) {
	return (
		row.eval === "aa-briefcase" &&
		row.family === point.family &&
		row.effort === point.effort
	);
}

/** Rates the first Briefcase point `onChart` and the second, taken off the
 * chart, `offChart`. */
export function briefcaseSnapshot(onChart: number, offChart: number) {
	const aa = readAaEvals(texts.aaEvals);
	const chart = readChart(texts.chart);
	const [first, second, ...rest] = chart.leaderboards["aa-briefcase"].models;
	const point = {
		...requireValue(first, "first Briefcase model"),
		score: onChart,
	};
	const missing = requireValue(second, "second Briefcase model");
	const rows = aa.rows.map((row) => {
		if (isRating(row, point)) return { ...row, score: onChart };
		return isRating(row, missing) ? { ...row, score: offChart } : row;
	});
	const files = {
		...texts,
		chart: JSON.stringify(withBriefcaseModels(chart, [point, ...rest])),
		aaEvals: JSON.stringify({ ...aa, rows }),
	};
	return { point, missing, files };
}
