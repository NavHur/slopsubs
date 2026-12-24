// Measures the spend that fills a weekly cap: `measure mark <planId> <used%> <resetsAt>`,
// then `measure build [--claude-dir <dir>]...` with every spending host's logs.

import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Clock, Console, Effect, Schema } from "effect";
import {
	BenchmarkDatasetSchema,
	LimitSamples,
	Plans,
} from "../src/domain/model.ts";
import {
	type Mark,
	MarkSchema,
	priceWindow,
	readClaudeMessages,
	requireRates,
} from "./claude-usage.ts";
import {
	commandOptions,
	decodeArgument,
	InvalidCommandArguments,
} from "./effects/arguments.ts";
import { decodeJsonFile, readJsonFile, TextFiles } from "./effects/files.ts";
import { MarkArgs } from "./measure-args.ts";

const ROOT = new URL("..", import.meta.url);
const MARKS = new URL("measurements/marks.jsonl", ROOT);
const SAMPLES = new URL("src/data/samples.json", ROOT);
const BENCHMARKS = new URL("src/data/benchmarks.json", ROOT);
const PLANS = new URL("src/data/plans.json", ROOT);

function mark(args: string[]) {
	return Effect.gen(function* () {
		const [plan, usedPercent, resets] = yield* Schema.decodeUnknownEffect(
			MarkArgs,
		)(args).pipe(
			Effect.mapError(
				(cause) =>
					new InvalidCommandArguments({
						message: "usage: measure mark <planId> <usedPercent> <resetsAt>",
						cause,
					}),
			),
		);
		const entry = yield* Schema.decodeUnknownEffect(MarkSchema)({
			at: new Date(yield* Clock.currentTimeMillis).toISOString(),
			plan,
			usedPercent,
			resetsAt: resets.toISOString(),
			host: hostname(),
		});
		const files = yield* TextFiles;
		yield* files.append(MARKS, `${JSON.stringify(entry)}\n`);
		yield* Console.log(
			`Marked ${plan} at ${entry.usedPercent}% (resets ${entry.resetsAt})`,
		);
	});
}

const readMarks = Effect.gen(function* () {
	const files = yield* TextFiles;
	const text = yield* files.read(MARKS);
	const lines = [...text.split("\n").entries()].filter(
		([, line]) => line.length > 0,
	);
	return yield* Effect.forEach(lines, ([index, line]) =>
		decodeJsonFile(MarkSchema, `${MARKS.href}:${index + 1}`, line),
	);
});
/** Consecutive marks of one plan inside one weekly window, gauge rising. */
function windows(marks: Mark[]): [Mark, Mark][] {
	const sorted = marks.toSorted((a, b) => a.at.localeCompare(b.at));
	return sorted.flatMap((start, i): [Mark, Mark][] => {
		const end = sorted
			.slice(i + 1)
			.find((m) => m.plan === start.plan && m.resetsAt === start.resetsAt);
		if (!end || end.usedPercent <= start.usedPercent) return [];
		return [[start, end]];
	});
}

const BuildOptions = Schema.Struct({
	"claude-dir": Schema.optional(Schema.Array(Schema.NonEmptyString)),
});

function buildOptions(args: string[]) {
	return commandOptions(
		BuildOptions,
		() =>
			parseArgs({
				args,
				options: { "claude-dir": { type: "string", multiple: true } },
			}).values,
	);
}

const reportSamples = Effect.fnUntraced(function* (
	samples: typeof LimitSamples.Type,
	unpriced: ReadonlySet<string>,
) {
	for (const s of samples) {
		const gauge = s.endUsedPercent - s.startUsedPercent;
		yield* Console.log(
			`${s.plan} ${s.from} → ${s.to}: $${s.apiUsd.toFixed(2)} for ${gauge}pp → $${((s.apiUsd / gauge) * 100).toFixed(0)}/week`,
		);
	}
	if (unpriced.size)
		yield* Console.warn(`Unpriced models skipped: ${[...unpriced].join(", ")}`);
});

/** A sample for each pair of marks, priced from the logs under `dirs`.
 * ceiling: Claude Code logs only; Codex rollouts need their own reader. */
const priceMarks = Effect.fnUntraced(function* (dirs: readonly string[]) {
	const { models } = yield* readJsonFile(BenchmarkDatasetSchema, BENCHMARKS);
	const messages = yield* readClaudeMessages(dirs);
	const unpriced = new Set<string>();
	const marks = yield* readMarks;
	const samples = yield* Schema.decodeUnknownEffect(LimitSamples)(
		windows(marks).map((window) =>
			priceWindow(window, messages, models, unpriced),
		),
	);
	yield* requireRates(samples, yield* readJsonFile(Plans, PLANS));
	return { samples, unpriced };
});

function build(args: string[]) {
	return Effect.gen(function* () {
		const options = yield* buildOptions(args);
		const dirs = options["claude-dir"] ?? [join(homedir(), ".claude/projects")];
		const { samples, unpriced } = yield* priceMarks(dirs);
		const files = yield* TextFiles;
		yield* files.write(SAMPLES, `${JSON.stringify(samples, null, 2)}\n`);
		yield* reportSamples(samples, unpriced);
	});
}

const main = Effect.gen(function* () {
	const [raw, ...args] = process.argv.slice(2);
	const command = yield* decodeArgument(
		Schema.Literals(["mark", "build"]),
		raw,
		"usage: measure <mark|build> ...",
	);
	switch (command) {
		case "mark":
			yield* mark(args);
			break;
		case "build":
			yield* build(args);
			break;
		default:
			command satisfies never;
	}
});

await Effect.runPromise(main.pipe(Effect.provide(TextFiles.layer)));
