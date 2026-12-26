import { describe, expect, it } from "vite-plus/test";
import { formatIntelligence } from "../src/lib/format.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import {
	briefcaseSnapshot,
	compare,
	readChart,
	texts,
	withBriefcaseModels,
} from "./data-snapshot-fixtures.ts";

function withScore(score: number) {
	const chart = readChart(texts.chart);
	const [first, ...rest] = chart.leaderboards["aa-briefcase"].models;
	const rescored = { ...requireValue(first, "first Briefcase model"), score };
	return {
		...texts,
		chart: JSON.stringify(withBriefcaseModels(chart, [rescored, ...rest])),
	};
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
});
