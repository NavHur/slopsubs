// The command-line flags and first summary line of scripts/import-aa-evals.ts.

import { Effect, Schema } from "effect";
import { isAaEvalId } from "../src/domain/aa-eval-index.ts";
import type { AaEvalId } from "../src/domain/eval-units.ts";
import { placeKey } from "../src/domain/release-identity.ts";
import {
	decodeArgument,
	FlagValue,
	InvalidCommandArguments,
} from "./effects/arguments.ts";

const Flag = Schema.Literals(["--html", "--eval-html"]);

/** An `--eval-html` value, `<eval>=<page.html>`: the eval's id, since one page
 * can chart several evals, and the cached page's path. */
function evalPagePath(value: string, cached: ReadonlyMap<AaEvalId, string>) {
	const at = value.indexOf("=");
	const evalId = value.slice(0, at);
	const path = value.slice(at + 1);
	if (!(at > 0 && isAaEvalId(evalId) && path))
		return Effect.fail(
			new InvalidCommandArguments({
				message: `--eval-html takes <eval>=<page.html> with a known eval, not ${value}`,
			}),
		);
	if (cached.has(evalId))
		return Effect.fail(
			new InvalidCommandArguments({
				message: `Repeated --eval-html for ${evalId}`,
			}),
		);
	return Effect.succeed([evalId, path] as const);
}

export function parseArgs(argv: string[]) {
	return Effect.gen(function* () {
		const html: string[] = [];
		const evalHtml = new Map<AaEvalId, string>();
		for (let i = 0; i < argv.length; i++) {
			const token = argv[i];
			const flag = yield* decodeArgument(
				Flag,
				token,
				`Unknown argument ${token}`,
			);
			const value = yield* decodeArgument(
				FlagValue,
				argv[++i],
				`${flag} needs a file path`,
			);
			if (flag === "--html") html.push(value);
			else {
				const [evalId, path] = yield* evalPagePath(value, evalHtml);
				evalHtml.set(evalId, path);
			}
		}
		return { html, evalHtml };
	});
}

/** How many eval rows were read and for how many model variants. */
export function summaryLine(
	rows: readonly { family: string; effort: string }[],
): string {
	const variants = new Set(rows.map((r) => placeKey(r.family, r.effort)));
	return `Read ${rows.length} eval rows for ${variants.size} model variants`;
}
