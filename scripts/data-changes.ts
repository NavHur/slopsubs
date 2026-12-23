// Prints what the working tree's generated data changed since a git ref.
// Usage and the "No data changed." last line: README.md, "Benchmark Data".

import { Effect, Layer, Schema, Console } from "effect";
import { readEndingSoon } from "./build-plans.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import { changesSince } from "./data-snapshot.ts";
import { InvalidCommandArguments } from "./effects/arguments.ts";
import { Commands } from "./effects/commands.ts";
import { TextFiles } from "./effects/files.ts";

const Args = Schema.Union([
	Schema.Tuple([Schema.NonEmptyString]),
	Schema.Tuple([
		Schema.NonEmptyString,
		Schema.Literal("--summary"),
		Schema.NonEmptyString,
	]),
]);

const main = Effect.gen(function* () {
	const [ref, , path] = yield* Schema.decodeUnknownEffect(Args)(
		process.argv.slice(2),
	).pipe(
		Effect.mapError(
			(cause) =>
				new InvalidCommandArguments({
					message: "Usage: data-changes.ts <ref> [--summary <file.md>]",
					cause,
				}),
		),
	);
	const { changes } = yield* changesSince(ref);
	const summary = renderDataChanges(changes, yield* readEndingSoon);
	const files = yield* TextFiles;
	if (path) yield* files.write(path, `${summary}\n`);
	yield* Console.log(summary);
});

await Effect.runPromise(
	main.pipe(Effect.provide(Layer.mergeAll(TextFiles.layer, Commands.layer))),
);
