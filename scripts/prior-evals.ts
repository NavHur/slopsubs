import { Effect, Schema } from "effect";
import { RETIRED_AA_EVAL } from "../src/domain/enums.ts";
import { AaEvalsDataset } from "../src/domain/model.ts";
import { decodeFileValue, readJsonFile } from "./effects/files.ts";

export function keepBaseEntry(item: unknown) {
	if (typeof item !== "object" || item === null)
		return item !== RETIRED_AA_EVAL.id;
	return !("eval" in item) || item.eval !== RETIRED_AA_EVAL.id;
}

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
	);
