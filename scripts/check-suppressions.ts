// Fails when a lint or type-check suppression is missing from the allowlist.
// Run from the repository root: `vp run lint:policy`.

import { Effect } from "effect";
import { Commands } from "./effects/commands.ts";
import { TextFiles } from "./effects/files.ts";
import { checkRepository } from "./lint/suppressions.ts";

const today = new Date().toISOString().slice(0, 10);
const problems = await Effect.runPromise(
	checkRepository(process.cwd(), today).pipe(
		Effect.provide([Commands.layer, TextFiles.layer]),
	),
);
if (problems.length > 0) {
	process.stderr.write(`${problems.join("\n")}\n`);
	process.exitCode = 1;
}
