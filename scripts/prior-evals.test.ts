import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Effect, type Schema } from "effect";
import { expect, it } from "vite-plus/test";
import type { AaEvalsDataset } from "../src/domain/model.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { readAaEvals, texts } from "./data-snapshot-fixtures.ts";
import { TextFiles } from "./effects/files.ts";
import { readPriorEvals } from "./prior-evals.ts";

const dataset = readAaEvals(texts.aaEvals);
const shipped = requireValue(dataset.rows[0], "first eval row");

/** The prior rows read from the shipped dataset with the fields replaced. */
async function priorRows(
	fields: Partial<Record<keyof AaEvalsDataset, Schema.Json | undefined>>,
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

it("drops incompatible prior workloads", async () => {
	const taskCounts = {
		"automationbench-aa": 657,
		"gdp-pdf": 99,
		omniscience: 3000,
	};
	const rows = ["automationbench-aa", "gdp-pdf", "omniscience"].map((id) =>
		Object.assign({}, shipped, { eval: id }),
	);
	expect(await priorRows({ taskCounts, rows })).toEqual([rows[2]]);
});

it("refuses a prior file that stamps no task counts", async () => {
	await expect(priorRows({ taskCounts: undefined })).rejects.toThrow(
		"taskCounts",
	);
});

it("imports prior rows without carrying CritPt into FrontierPhysics", async () => {
	const rows = [shipped, { ...shipped, eval: "critpt-v2-hard" }];
	const evals = [shipped.eval, "critpt-v2-hard"];
	expect(await priorRows({ evals, rows })).toEqual([shipped]);
});
