import { Effect, Schema } from "effect";
import { AA_EVAL_INDEX } from "../src/domain/aa-eval-index.ts";
import { RETIRED_AA_EVAL } from "../src/domain/enums.ts";
import type { AaEvalId } from "../src/domain/eval-units.ts";
import { AaEvalsDataset } from "../src/domain/model.ts";
import { decodeFileValue, readJsonFile } from "./effects/files.ts";

export function keepBaseEntry(item: unknown) {
	if (typeof item !== "object" || item === null)
		return item !== RETIRED_AA_EVAL.id;
	return !("eval" in item) || item.eval !== RETIRED_AA_EVAL.id;
}

// GDP.pdf changed workload at the same count, so omit it from v5.0.
const legacyCounts: Partial<Record<AaEvalId, number>> = {
	"aa-briefcase": 91,
	"automationbench-aa": 657,
	"terminalbench-4-1": 66,
	"frontiercode-2-0": 132,
	omniscience: 3000,
	"hle-diamond": 1000,
	"terminal-bench-science": 70,
};

export const readPriorEvals = (path: string | URL) =>
	readJsonFile(
		Schema.Struct({
			...AaEvalsDataset.fields,
			evals: Schema.Array(Schema.Unknown),
			rows: Schema.Array(Schema.Unknown),
		}),
		path,
	).pipe(
		Effect.flatMap((data) =>
			decodeFileValue(AaEvalsDataset, path, {
				...data,
				evals: data.evals.filter(keepBaseEntry),
				rows: data.rows.filter(keepBaseEntry),
			}),
		),
		Effect.map(({ rows, taskCounts = legacyCounts }) => ({
			rows: rows.filter(
				(row) => taskCounts[row.eval] === AA_EVAL_INDEX[row.eval].tasks,
			),
		})),
	);
