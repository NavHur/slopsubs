// Reads Claude Code's logs and prices them between two weekly-gauge marks.

import { join } from "node:path";
import { Data, Effect, Option, Result, Schema } from "effect";
import { unratedFamily } from "../src/domain/capacity.ts";
import {
	type BenchmarkPoint,
	isPercent,
	type LimitSamples,
	type Plan,
} from "../src/domain/model.ts";
import {
	type ClaudeUsage,
	ClaudeUsageSchema,
	claudeMessageUsd,
	modelFamilySlug,
	priceFor,
} from "../src/domain/pricing.ts";
import { UtcTimestamp } from "../src/domain/wire-schemas.ts";
import {
	decodeFileValue,
	decodeJsonFile,
	type FileReadError,
	type InvalidJsonFile,
	TextFiles,
} from "./effects/files.ts";

/** A weekly gauge reading from /usage, recorded by `measure mark`. */
export const MarkSchema = Schema.Struct({
	at: UtcTimestamp,
	plan: Schema.NonEmptyString,
	usedPercent: Schema.Finite.check(isPercent),
	resetsAt: UtcTimestamp,
	host: Schema.String,
});
export type Mark = typeof MarkSchema.Type;

const AssistantTag = Schema.Struct({ type: Schema.Literal("assistant") });
const ClaudeLine = Schema.Struct({
	...AssistantTag.fields,
	timestamp: UtcTimestamp,
	requestId: Schema.optional(Schema.String),
	requestRef: Schema.optional(Schema.String),
	message: Schema.Struct({
		id: Schema.String,
		model: Schema.String,
		usage: Schema.optional(Schema.NullOr(ClaudeUsageSchema)),
	}),
});

export type ClaudeMessage = { at: number; model: string; usage: ClaudeUsage };
type PricedLine = readonly [requestKey: string, message: ClaudeMessage];
const isAssistant = Schema.is(AssistantTag);

function assistantMessage(line: string, path: string, lineNumber: number) {
	return Effect.gen(function* () {
		if (!/"type"\s*:\s*"assistant"/.test(line))
			return Option.none<PricedLine>();
		const location = `${path}:${lineNumber}`;
		const raw = yield* decodeJsonFile(Schema.Unknown, location, line);
		if (!isAssistant(raw)) return Option.none<PricedLine>();
		const { message, timestamp, requestId, requestRef } =
			yield* decodeFileValue(ClaudeLine, location, raw);
		const { usage } = message;
		if (!usage) return Option.none<PricedLine>();
		const request = requestRef ?? requestId ?? "";
		return Option.some<PricedLine>([
			`${message.id}:${request}`,
			{ at: Date.parse(timestamp), model: message.model, usage },
		]);
	});
}

function readClaudeFile(path: string, seen: Map<string, ClaudeMessage>) {
	return Effect.gen(function* () {
		const files = yield* TextFiles;
		const lines = (yield* files.read(path)).split("\n");
		for (const [index, line] of lines.entries()) {
			const entry = yield* assistantMessage(line, path, index + 1);
			if (Option.isSome(entry)) seen.set(...entry.value);
		}
	});
}

function readClaudeDir(
	dir: string,
	seen: Map<string, ClaudeMessage>,
): Effect.Effect<void, InvalidJsonFile | FileReadError, TextFiles> {
	return Effect.gen(function* () {
		const files = yield* TextFiles;
		for (const entry of yield* files.list(dir)) {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) yield* readClaudeDir(path, seen);
			else if (entry.name.endsWith(".jsonl")) yield* readClaudeFile(path, seen);
		}
	});
}

/** Assistant messages from Claude Code logs, deduplicated across re-writes. */
export function readClaudeMessages(dirs: readonly string[]) {
	return Effect.gen(function* () {
		const seen = new Map<string, ClaudeMessage>();
		for (const dir of dirs) yield* readClaudeDir(dir, seen);
		return [...seen.values()];
	});
}

type Window = { from: number; to: number };

/** API-equivalent spend by family inside the window; unpriced models collect. */
function spendByFamily(
	{ from, to }: Window,
	messages: ClaudeMessage[],
	benchmarks: BenchmarkPoint[],
	unpriced: Set<string>,
) {
	const byFamily: Record<string, number> = {};
	for (const m of messages.filter(({ at }) => at >= from && at < to)) {
		const price = priceFor(m.model, benchmarks);
		if (Result.isFailure(price)) {
			unpriced.add(price.failure.modelId);
			continue;
		}
		const family = modelFamilySlug(m.model);
		const usd = claudeMessageUsd(m.usage, price.success);
		byFamily[family] = (byFamily[family] ?? 0) + usd;
	}
	return byFamily;
}

export function priceWindow(
	[start, end]: [Mark, Mark],
	messages: ClaudeMessage[],
	benchmarks: BenchmarkPoint[],
	unpriced: Set<string>,
): (typeof LimitSamples.Encoded)[number] {
	const window = { from: Date.parse(start.at), to: Date.parse(end.at) };
	const byFamily = spendByFamily(window, messages, benchmarks, unpriced);
	return {
		plan: start.plan,
		from: start.at,
		to: end.at,
		startUsedPercent: start.usedPercent,
		endUsedPercent: end.usedPercent,
		apiUsd: Object.values(byFamily).reduce((a, b) => a + b, 0),
		apiUsdByFamily: byFamily,
		host: start.host,
	};
}

export class UnratedSpend extends Data.TaggedError("UnratedSpend")<{
	message: string;
}> {}

/** Fails on a sample the site could not value, before it is written. */
export function requireRates(
	samples: typeof LimitSamples.Type,
	plans: readonly Plan[],
) {
	return Effect.forEach(
		samples,
		(sample) => {
			const window = `${sample.plan} sample ${sample.from} → ${sample.to}`;
			const plan = plans.find((p) => p.id === sample.plan);
			if (!plan)
				return Effect.fail(
					new UnratedSpend({ message: `${window} names no shipped plan` }),
				);
			const family =
				plan.reportedCap && unratedFamily(plan.reportedCap, sample);
			return family
				? Effect.fail(
						new UnratedSpend({
							message: `${window} has spend on ${family}, which its reported cap gives no rate for`,
						}),
					)
				: Effect.void;
		},
		{ discard: true },
	);
}
