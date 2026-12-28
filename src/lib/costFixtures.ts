// Costs for the tests that draw a model, whatever a refresh leaves in the data.

import * as Struct from "effect/Struct";
import { leaderboards } from "#/data";
import { hasCost } from "#/domain/cost";

/** Gives every run without a cost for its tasks one of $1, for as long as the
 * test file runs, so that a model which loses its cost still draws. */
export function costEveryRun(): void {
	for (const board of Object.values(leaderboards))
		Object.assign(board, {
			models: board.models.map((run) =>
				hasCost(run) ? run : Struct.assign(run, { costPerTaskUsd: 1 }),
			),
		});
}
