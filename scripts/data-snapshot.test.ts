import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { SUPERSEDED_AA_EVAL } from "../src/domain/enums.ts";
import {
	type AaEvalsDataset,
	AaEvalsDatasetSchema,
	type ChartData,
	ChartDataSchema,
} from "../src/domain/model.ts";
import { formatIntelligence } from "../src/lib/format.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import { compareTexts } from "./data-snapshot.ts";
import { TextFiles } from "./effects/files.ts";
import { readPriorEvals } from "./prior-evals.ts";

function read(file: string) {
	return readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8");
}
const texts = {
	benchmarks: read("benchmarks.json"),
	aaEvals: read("aa-evals.json"),
	frontierCode: read("frontiercode.json"),
	chart: read("chart-benchmarks.json"),
	plans: read("plans.json"),
	samples: read("samples.json"),
};
function compare(base: typeof texts, current: typeof texts) {
	return Effect.runPromise(compareTexts("origin/main", base, current));
}

const readChart = Schema.decodeUnknownSync(
	Schema.fromJsonString(ChartDataSchema),
);
const readAaEvals = Schema.decodeUnknownSync(
	Schema.fromJsonString(AaEvalsDatasetSchema),
);

/** `chart` with the AA Briefcase board's models replaced. */
function withBriefcaseModels(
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

function withScore(score: number) {
	const chart = readChart(texts.chart);
	const [first, ...rest] = chart.leaderboards["aa-briefcase"].models;
	const rescored = { ...requireValue(first, "first Briefcase model"), score };
	return {
		...texts,
		chart: JSON.stringify(withBriefcaseModels(chart, [rescored, ...rest])),
	};
}

type Rated = { family: string; effort: string };

function isRating(row: AaEvalsDataset["rows"][number], point: Rated) {
	return (
		row.eval === "aa-briefcase" &&
		row.family === point.family &&
		row.effort === point.effort
	);
}

/** Rates the first Briefcase point `onChart` and the second, taken off the
 * chart, `offChart`. */
function briefcaseSnapshot(onChart: number, offChart: number) {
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

const NO_CHANGES = {
	familiesAdded: [],
	familiesRemoved: [],
	scores: [],
	prices: [],
	planValues: [],
	planFields: [],
	taskFigures: [],
	frontier: [],
	identities: [],
	changedFiles: [],
	refetchedFiles: [],
};

describe("comparing data snapshots", () => {
	it("finds no changes between identical copies", async () => {
		await expect(compare(texts, texts)).resolves.toEqual(NO_CHANGES);
	});
	it("prints the AA Briefcase move between the scores shown on the site", async () => {
		const changes = await compare(withScore(1797.05), withScore(1796.94));
		expect(renderDataChanges(changes, [])).toContain(
			`${formatIntelligence(1797.05)} → ${formatIntelligence(1796.94)} (−0.1)`,
		);
	});
	it("lists imported Briefcase moves once each, including a point missing from both charts", async () => {
		const before = briefcaseSnapshot(1700, 1626.76);
		const after = briefcaseSnapshot(1708, 1633.76);
		const changes = await compare(before.files, after.files);
		const [moves] = renderDataChanges(changes, []).split("### Scores");
		const { point, missing } = before;
		expect(
			moves?.split(
				`${missing.name} (${missing.effortLabel}): 1626.8 → 1633.8 (+7.0)`,
			),
		).toHaveLength(2);
		expect(
			moves?.split(
				`${point.name} (${point.effortLabel}): 1700.0 → 1708.0 (+8.0)`,
			),
		).toHaveLength(2);
	});
});

describe("comparing data snapshots", () => {
	describe("an AA Briefcase move over 3 Elo", () => {
		const before = withScore(1670.7);
		const after = withScore(1664.2);

		it("is accepted and listed in the summary", async () => {
			const changes = await compare(before, after);
			expect(renderDataChanges(changes, [])).toContain(
				"### AA Briefcase moves over 3 Elo, taken from AA",
			);
		});
		it("still fails when a refreshed file fails to decode", async () => {
			await expect(
				compare(before, { ...after, plans: "[{}]" }),
			).rejects.toHaveProperty("path", "src/data/plans.json");
		});
	});
	it("names the git ref when its copy of a file fails to decode", async () => {
		await expect(
			compare({ ...texts, plans: "[{}]" }, texts),
		).rejects.toHaveProperty("path", "origin/main:src/data/plans.json");
	});
	it("names the working tree path when its copy fails to decode", async () => {
		await expect(
			compare(texts, { ...texts, plans: "[{}]" }),
		).rejects.toHaveProperty("path", "src/data/plans.json");
	});
	it("reports FrontierPhysics as new even for models with a CritPt score", async () => {
		const changes = await compare(
			{
				...texts,
				aaEvals: withCritPtId(texts.aaEvals),
				chart: withCritPtId(texts.chart),
			},
			texts,
		);
		expect(changes.scores.length).toBeGreaterThan(0);
		for (const change of changes.scores)
			expect(change).toMatchObject({
				benchmark: "frontierphysics",
				kind: "new",
			});
	});
});

/** `files` with `point`'s Briefcase board cost, or its Index cost, tenfold. */
function withTenfoldCost(
	files: typeof texts,
	point: Rated,
	board: "aa-briefcase" | "intelligence",
) {
	const chart = readChart(files.chart);
	const models = chart.leaderboards[board].models.map((m) =>
		m.family === point.family && m.effort === point.effort
			? { ...m, costPerTaskUsd: (m.costPerTaskUsd ?? 1) * 10 }
			: m,
	);
	const leaderboards = {
		...chart.leaderboards,
		[board]: { ...chart.leaderboards[board], models },
	};
	return { ...files, chart: JSON.stringify({ ...chart, leaderboards }) };
}

describe("task figures when a Briefcase rating also moved", () => {
	it.each(["aa-briefcase", "intelligence"] as const)(
		"lists only the %s cost move",
		async (board) => {
			const before = briefcaseSnapshot(1700, 1626.76);
			const after = briefcaseSnapshot(1701, 1626.76);
			const changes = await compare(
				before.files,
				withTenfoldCost(after.files, before.point, board),
			);
			expect(changes.taskFigures.map((c) => c.benchmark)).toEqual([board]);
		},
	);
});

function withCritPtId(text: string) {
	return text.replaceAll('"frontierphysics"', '"critpt-v2-hard"');
}

/** `text`'s chart with the successor board's first score raised by `gain`. */
function rescoredSuccessor(text: string, gain: number) {
	const chart = readChart(text);
	const { successor } = SUPERSEDED_AA_EVAL;
	const board = chart.leaderboards[successor];
	const [first, ...rest] = board.models;
	const top = requireValue(first, "first successor model");
	const score = requireValue(top.score, "first successor score") + gain;
	const models = [{ ...top, score }, ...rest];
	const leaderboards = {
		...chart.leaderboards,
		[successor]: { ...board, models },
	};
	return { ...chart, leaderboards };
}

describe("comparing data snapshots", () => {
	describe("when the base predates the Terminal-Bench 4.1 rename", () => {
		const { id, successor } = SUPERSEDED_AA_EVAL;
		function asBefore(text: string) {
			return text.replaceAll(`"${successor}"`, `"${id}"`);
		}
		const base = {
			...texts,
			aaEvals: asBefore(texts.aaEvals),
			chart: asBefore(texts.chart),
		};

		it("decodes the base and counts the renamed files as changed", async () => {
			await expect(compare(base, texts)).resolves.toEqual({
				...NO_CHANGES,
				changedFiles: ["aa-evals.json", "chart-benchmarks.json"],
			});
		});
		it("still reports a score that changed since the base", async () => {
			const rescored = rescoredSuccessor(texts.chart, 10);
			const changes = await compare(base, {
				...texts,
				chart: JSON.stringify(rescored),
			});
			expect(changes.scores).toHaveLength(1);
			expect(changes.scores[0]).toMatchObject({ benchmark: successor });
			expect(changes.changedFiles).toEqual([
				"aa-evals.json",
				"chart-benchmarks.json",
			]);
		});
		it("keeps the current copy strict about the superseded id", async () => {
			await expect(compare(texts, base)).rejects.toHaveProperty(
				"path",
				"src/data/aa-evals.json",
			);
		});
	});
});

it.each([
	undefined,
	{ "automationbench-aa": 657, "gdp-pdf": 99, omniscience: 3000 },
])("drops incompatible prior workloads with counts %j", async (taskCounts) => {
	const dir = mkdtempSync(`${tmpdir()}/prior-evals-`);
	try {
		const path = `${dir}/aa-evals.json`;
		const data = readAaEvals(texts.aaEvals);
		const first = requireValue(data.rows[0], "first eval row");
		const rows = ["automationbench-aa", "gdp-pdf", "omniscience"].map((id) =>
			Object.assign({}, first, { eval: id }),
		);
		writeFileSync(path, JSON.stringify({ ...data, taskCounts, rows }));
		const prior = await Effect.runPromise(
			readPriorEvals(path).pipe(Effect.provide(TextFiles.layer)),
		);
		expect(prior.rows).toEqual([rows[2]]);
	} finally {
		rmSync(dir, { recursive: true });
	}
});

it("imports prior rows without carrying CritPt into FrontierPhysics", async () => {
	const dir = mkdtempSync(`${tmpdir()}/prior-evals-`);
	try {
		const path = `${dir}/aa-evals.json`;
		const data = readAaEvals(texts.aaEvals);
		const current = requireValue(data.rows[0], "first eval row");
		writeFileSync(
			path,
			JSON.stringify({
				...data,
				evals: [current.eval, "critpt-v2-hard"],
				rows: [current, { ...current, eval: "critpt-v2-hard" }],
			}),
		);
		const prior = await Effect.runPromise(
			readPriorEvals(path).pipe(Effect.provide(TextFiles.layer)),
		);
		expect(prior.rows).toEqual([current]);
	} finally {
		rmSync(dir, { recursive: true });
	}
});
