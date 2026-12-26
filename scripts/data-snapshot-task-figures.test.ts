import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { BenchmarkDatasetSchema } from "../src/domain/model.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import type { texts } from "./data-snapshot-fixtures.ts";
import {
	briefcaseSnapshot,
	compare,
	type Rated,
	readChart,
} from "./data-snapshot-fixtures.ts";

const readCatalog = Schema.decodeUnknownSync(
	Schema.fromJsonString(BenchmarkDatasetSchema),
);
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

/** `files` with `point`'s Index cost tenfold in the catalog and on its board. */
function withTenfoldIndexCost(files: typeof texts, point: Rated) {
	const catalog = readCatalog(files.benchmarks);
	const models = catalog.models.map((m) =>
		m.family === point.family && m.effort === point.effort
			? { ...m, costPerTaskUsd: (m.costPerTaskUsd ?? 1) * 10 }
			: m,
	);
	const benchmarks = JSON.stringify({ ...catalog, models });
	return withTenfoldCost({ ...files, benchmarks }, point, "intelligence");
}

describe("a Briefcase rating move for a point off the chart", () => {
	it("lists its score and leaves the Index cost move to the Index", async () => {
		const before = briefcaseSnapshot(1700, 1626.76);
		const after = briefcaseSnapshot(1700, 1633.76);
		const { missing } = before;
		const changes = await compare(
			before.files,
			withTenfoldIndexCost(after.files, missing),
		);
		expect(renderDataChanges(changes, [])).toContain(
			`${missing.name} (${missing.effortLabel}): 1626.8 → 1633.8 (+7.0)`,
		);
		expect(changes.taskFigures.map((c) => c.benchmark)).toEqual([
			"intelligence",
		]);
	});
});
