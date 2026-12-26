// Fails when a data refresh PR changes a file outside src/data/*.json.
// Usage, run by Verify: `node scripts/check-refresh-scope.ts <base-sha> <head-sha>`.

import { Effect } from "effect";
import { Commands } from "./effects/commands.ts";
import { outsideRefreshScope } from "./refresh-scope.ts";

const [base, head] = process.argv.slice(2);
if (!base || !head) {
	throw new Error("Usage: check-refresh-scope.ts <base-sha> <head-sha>");
}

// --no-renames, so a file moved out of src/data lists its old path too.
const diff = await Effect.runPromise(
	Effect.gen(function* () {
		const commands = yield* Commands;
		return yield* commands.capture(
			"git",
			["diff", "--no-renames", "--name-only", `${base}...${head}`],
			{},
		);
	}).pipe(Effect.provide(Commands.layer)),
);
const outside = outsideRefreshScope(diff.split("\n").filter(Boolean));
if (outside.length > 0) {
	process.stderr.write(
		`A data refresh may change only src/data/*.json (docs/agents/data-refresh.md). It changed:\n${outside.join("\n")}\n`,
	);
	process.exitCode = 1;
}
