import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { SUPERSEDED_AA_EVAL } from "../src/domain/enums.ts";
import { formatIntelligence } from "../src/lib/format.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import { compareTexts } from "./data-snapshot.ts";
import { TextFiles } from "./effects/files.ts";
import { readPriorEvals } from "./prior-evals.ts";

const read = (file: string) =>
	readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8");
const texts = {
	benchmarks: read("benchmarks.json"),
	aaEvals: read("aa-evals.json"),
	frontierCode: read("frontiercode.json"),
	chart: read("chart-benchmarks.json"),
	plans: read("plans.json"),
	samples: read("samples.json"),
};
const compare = (base: typeof texts, current: typeof texts) =>
	Effect.runPromise(compareTexts("origin/main", base, current));

const withScore = (score: number) => {
	const chart = JSON.parse(texts.chart);
	chart.leaderboards["aa-briefcase"].models[0].score = score;
	return { ...texts, chart: JSON.stringify(chart) };
};

describe("comparing data snapshots", () => {
	it("finds no changes between identical copies", async () => {
		await expect(compare(texts, texts)).resolves.toEqual({
			familiesAdded: [],
			familiesRemoved: [],
			scores: [],
			prices: [],
			planValues: [],
			changedFiles: [],
			refetchedFiles: [],
		});
	});
	it("prints the AA Briefcase move between the scores shown on the site", async () => {
		const changes = await compare(withScore(1797.05), withScore(1796.94));
		expect(renderDataChanges(changes, [])).toContain(
			`${formatIntelligence(1797.05)} → ${formatIntelligence(1796.94)} (−0.1)`,
		);
	});
	it("lists imported Briefcase moves once each, including a point missing from both charts", async () => {
		const snapshot = (onChart: number, offChart: number) => {
			const aa = JSON.parse(texts.aaEvals);
			const chart = JSON.parse(texts.chart);
			const board = chart.leaderboards["aa-briefcase"];
			const point = board.models[0];
			const [missing] = board.models.splice(1, 1);
			point.score = onChart;
			const rating = (family: string, effort: string) =>
				aa.rows.find(
					(row: { family: string; effort: string; eval: string }) =>
						row.eval === "aa-briefcase" &&
						row.family === family &&
						row.effort === effort,
				);
			rating(point.family, point.effort).score = onChart;
			rating(missing.family, missing.effort).score = offChart;
			return {
				point,
				missing,
				files: {
					...texts,
					chart: JSON.stringify(chart),
					aaEvals: JSON.stringify(aa),
				},
			};
		};
		const before = snapshot(1700, 1626.76);
		const after = snapshot(1708, 1633.76);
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
		const old = (text: string) =>
			text.replaceAll('"frontierphysics"', '"critpt-v2-hard"');
		const changes = await compare(
			{ ...texts, aaEvals: old(texts.aaEvals), chart: old(texts.chart) },
			texts,
		);
		expect(changes.scores.length).toBeGreaterThan(0);
		for (const change of changes.scores)
			expect(change).toMatchObject({
				benchmark: "frontierphysics",
				kind: "new",
			});
	});

	describe("when the base predates the Terminal-Bench 4.1 rename", () => {
		const { id, successor } = SUPERSEDED_AA_EVAL;
		const asBefore = (text: string) =>
			text.replaceAll(`"${successor}"`, `"${id}"`);
		const base = {
			...texts,
			aaEvals: asBefore(texts.aaEvals),
			chart: asBefore(texts.chart),
		};

		it("decodes the base and counts the renamed files as changed", async () => {
			await expect(compare(base, texts)).resolves.toEqual({
				familiesAdded: [],
				familiesRemoved: [],
				scores: [],
				prices: [],
				planValues: [],
				changedFiles: ["aa-evals.json", "chart-benchmarks.json"],
				refetchedFiles: [],
			});
		});
		it("still reports a score that changed since the base", async () => {
			const rescored = JSON.parse(texts.chart);
			rescored.leaderboards[successor].models[0].score += 10;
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
	const dir = mkdtempSync(tmpdir() + "/prior-evals-");
	try {
		const path = dir + "/aa-evals.json";
		const data = JSON.parse(texts.aaEvals);
		const rows = ["automationbench-aa", "gdp-pdf", "omniscience"].map((id) => ({
			...data.rows[0],
			eval: id,
		}));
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
	const dir = mkdtempSync(tmpdir() + "/prior-evals-");
	try {
		const path = dir + "/aa-evals.json";
		const data = JSON.parse(texts.aaEvals);
		const current = data.rows[0];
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
