import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Effect, Schema } from "effect";
import { expect, it } from "vite-plus/test";
import { type AaEvalsDataset, CatalogSchema } from "../src/domain/model.ts";
import {
	describeRelease,
	pointRelease,
} from "../src/domain/release-identity.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { readAaEvals, texts } from "./data-snapshot-fixtures.ts";
import { TextFiles } from "./effects/files.ts";
import { readPriorEvals } from "./prior-evals.ts";
import { UNRECORDED_RELEASES } from "./unrecorded-releases.ts";

const dataset = readAaEvals(texts.aaEvals);
const { release: _, ...unrecorded } = requireValue(
	dataset.rows[0],
	"first eval row",
);
const recorded = {
	...unrecorded,
	release: { name: "Model", released: "2026-12-01" },
};

/** The prior rows read from the shipped dataset with the fields replaced. */
async function priorRows(
	fields: Partial<Record<keyof AaEvalsDataset, Schema.Json>>,
) {
	const dir = mkdtempSync(`${tmpdir()}/prior-evals-`);
	try {
		const path = `${dir}/aa-evals.json`;
		writeFileSync(path, JSON.stringify({ ...dataset, ...fields }));
		const prior = await Effect.runPromise(
			readPriorEvals(path).pipe(Effect.provide(TextFiles.layer)),
		);
		return prior.rows;
	} finally {
		rmSync(dir, { recursive: true });
	}
}

it.each([
	undefined,
	{ "automationbench-aa": 657, "gdp-pdf": 99, omniscience: 3000 },
])("drops incompatible prior workloads with counts %j", async (taskCounts) => {
	const rows = ["automationbench-aa", "gdp-pdf", "omniscience"].map((id) =>
		Object.assign({}, recorded, { eval: id }),
	);
	expect(await priorRows({ taskCounts, rows })).toEqual([rows[2]]);
});

it("imports prior rows without carrying CritPt into FrontierPhysics", async () => {
	const rows = [recorded, { ...recorded, eval: "critpt-v2-hard" }];
	const evals = [recorded.eval, "critpt-v2-hard"];
	expect(await priorRows({ evals, rows })).toEqual([recorded]);
});

it("gives an unrecorded row its family's release of 2026-12-25, and drops an unknown family's", async () => {
	const known = { ...unrecorded, family: "deepseek-v4-1-flash" };
	const unknown = { ...unrecorded, family: "listed-later" };
	expect(await priorRows({ rows: [known, unknown] })).toEqual([
		{
			...known,
			release: { name: "DeepSeek V4.1 Flash 1214", released: "2026-12-14" },
		},
	]);
});

it("knows the release of every row the dataset ships", () => {
	const unknown = dataset.rows.filter(
		(row) => !row.release && !UNRECORDED_RELEASES.has(row.family),
	);
	expect(unknown).toEqual([]);
});

// A failure after a catalog family moves to a new release means the table is due
// for deletion (docs/adr/0001), not for an update.
it("freezes each family at the release benchmarks.json lists for it", () => {
	const { models } = Schema.decodeUnknownSync(
		Schema.fromJsonString(CatalogSchema),
	)(texts.benchmarks);
	const frozen = [...UNRECORDED_RELEASES];
	const listed = frozen.map(([family]) => {
		const points = models.filter((model) => model.family === family);
		const releases = points.map((p) => describeRelease(pointRelease(p)));
		return [family, [...new Set(releases)]];
	});
	expect(listed).toEqual(
		frozen.map(([family, release]) => [family, [describeRelease(release)]]),
	);
});
