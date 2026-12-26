// Fails when a data refresh PR changes a file other than the generated data.
// Usage, run by Verify: `node scripts/check-refresh-scope.ts <base-sha> <head-sha>`.

import { Effect, Schema } from "effect";
import { InvalidCommandArguments } from "./effects/arguments.ts";
import { Commands } from "./effects/commands.ts";
import { outsideRefreshScope, REFRESH_FILES } from "./refresh-scope.ts";

const Args = Schema.Tuple([Schema.NonEmptyString, Schema.NonEmptyString]);

const main = Effect.gen(function* () {
	const [base, head] = yield* Schema.decodeUnknownEffect(Args)(
		process.argv.slice(2),
	).pipe(
		Effect.mapError(
			(cause) =>
				new InvalidCommandArguments({
					message: "Usage: check-refresh-scope.ts <base-sha> <head-sha>",
					cause,
				}),
		),
	);
	const commands = yield* Commands;
	// --no-renames, so a file moved into src/data still lists the path it came from.
	return yield* commands.capture(
		"git",
		["diff", "--no-renames", "--name-only", `${base}...${head}`],
		{},
	);
});

const diff = await Effect.runPromise(main.pipe(Effect.provide(Commands.layer)));
const outside = outsideRefreshScope(diff.split("\n").filter(Boolean));
if (outside.length > 0) {
	process.stderr.write(
		`A data refresh may change only ${REFRESH_FILES.join(", ")} (docs/agents/data-refresh.md). It changed:\n${outside.join("\n")}\n`,
	);
	process.exitCode = 1;
}
