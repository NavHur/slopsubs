// Reads the generated data files from the working tree or a git ref, and
// compares them, for the refresh scripts.

import { Data, Effect, Predicate, Schema, Struct } from "effect";
import { byPoint } from "../src/domain/data-changes-details.ts";
import {
	type DataSnapshot,
	summarizeDataChanges,
} from "../src/domain/data-changes.ts";
import { RETIRED_AA_EVAL, SUPERSEDED_AA_EVAL } from "../src/domain/enums.ts";
import { GENERATED_FILES } from "../src/domain/generated-files.ts";
import {
	AaEvalsDatasetSchema,
	BenchmarkDatasetSchema,
	ChartDataSchema,
	FrontierCodeDatasetSchema,
	LimitSamples,
	Plans,
} from "../src/domain/model.ts";
import { Commands } from "./effects/commands.ts";
import {
	decodeFileValue,
	decodeJsonFile,
	type InvalidJsonFile,
	TextFiles,
} from "./effects/files.ts";
import { keepBaseEntry } from "./prior-evals.ts";

const ROOT = new URL("..", import.meta.url);
const DATA_DIR = "src/data/";
/** Room for `git show` of the largest generated file, several times over. */
const GIT_SHOW_MAX_BYTES = 64 * 1024 * 1024;

type FileName =
	| (typeof GENERATED_FILES)[keyof typeof GENERATED_FILES]
	| "samples.json";
type Texts = Record<keyof typeof GENERATED_FILES | "samples", string>;

class GitReadError extends Data.TaggedError("GitReadError")<{
	ref: string;
	file: FileName;
	cause: unknown;
}> {
	override get message() {
		return `Cannot read ${this.file} at ${this.ref}: ${String(this.cause)}`;
	}
}

const readGitFile = Effect.fnUntraced(function* (ref: string, file: FileName) {
	const commands = yield* Commands;
	return yield* commands
		.capture("git", ["show", "--end-of-options", `${ref}:${DATA_DIR}${file}`], {
			cwd: ROOT,
			maxBuffer: GIT_SHOW_MAX_BYTES,
		})
		.pipe(Effect.mapError((cause) => new GitReadError({ ref, file, cause })));
});

function readTexts<E, R>(
	read: (file: FileName) => Effect.Effect<string, E, R>,
) {
	return Effect.all(
		{
			benchmarks: read(GENERATED_FILES.benchmarks),
			aaEvals: read(GENERATED_FILES.aaEvals),
			frontierCode: read(GENERATED_FILES.frontierCode),
			chart: read(GENERATED_FILES.chart),
			plans: read(GENERATED_FILES.plans),
			samples: read("samples.json"),
		},
		{ concurrency: "unbounded" },
	);
}

function successorId(id: string) {
	return (
		[SUPERSEDED_AA_EVAL, RETIRED_AA_EVAL].find((entry) => entry.id === id)
			?.successor ?? id
	);
}

function isJsonArray(value: Schema.Json): value is Schema.JsonArray {
	return Array.isArray(value);
}

function isJsonObject(value: Schema.Json): value is Schema.JsonObject {
	return Predicate.isObject(value);
}

function isRetiredChart(
	key: string,
	item: Schema.Json,
): item is Schema.JsonObject {
	return key === RETIRED_AA_EVAL.id && isJsonObject(item);
}

/** Decode older snapshots with today's eval IDs. Terminal-Bench was
 * rescored, but FrontierPhysics has no comparable CritPt scores. */
function upgradeBaseEvals(value: Schema.Json): Schema.Json {
	if (Predicate.isString(value)) return successorId(value);
	if (isJsonArray(value))
		return value.filter(keepBaseEntry).map(upgradeBaseEvals);
	if (!isJsonObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, item]) =>
			isRetiredChart(key, item)
				? [RETIRED_AA_EVAL.successor, Struct.assign(item, { models: [] })]
				: [successorId(key), upgradeBaseEvals(item)],
		),
	);
}

function keepAsWritten(raw: Schema.Json) {
	return raw;
}

type Upgrade = (raw: Schema.Json) => Schema.Json;
type FileLabel = (file: FileName) => string;

function decodeDataset<S extends Schema.Constraint>(
	schema: S,
	path: string,
	text: string,
	upgrade: Upgrade,
) {
	return Effect.gen(function* () {
		// The raw JSON also matters when comparing metadata the schema drops, so
		// it stays as written; only what the schema decodes is upgraded.
		const raw = yield* decodeJsonFile(Schema.Json, path, text);
		const data = yield* decodeFileValue(schema, path, upgrade(raw));
		return { data, raw };
	});
}

function decodeGenerated(texts: Texts, label: FileLabel, upgrade: Upgrade) {
	function dataset<S extends Schema.Constraint>(
		field: keyof typeof GENERATED_FILES,
		schema: S,
	) {
		const path = label(GENERATED_FILES[field]);
		return decodeDataset(schema, path, texts[field], upgrade);
	}
	return Effect.all({
		benchmarks: dataset("benchmarks", BenchmarkDatasetSchema),
		aaEvals: dataset("aaEvals", AaEvalsDatasetSchema),
		frontierCode: dataset("frontierCode", FrontierCodeDatasetSchema),
		chart: dataset("chart", ChartDataSchema),
		plans: dataset("plans", Plans),
	});
}

function decodeSnapshot(
	texts: Texts,
	label: FileLabel,
	upgrade: Upgrade,
): Effect.Effect<DataSnapshot, InvalidJsonFile> {
	return Effect.gen(function* () {
		const { benchmarks, aaEvals, frontierCode, chart, plans } =
			yield* decodeGenerated(texts, label, upgrade);
		return {
			benchmarks: benchmarks.data,
			aaEvals: aaEvals.data,
			frontierCode: frontierCode.data,
			chart: chart.data,
			plans: plans.data,
			samples: yield* decodeJsonFile(
				LimitSamples,
				label("samples.json"),
				texts.samples,
			),
			raw: {
				benchmarks: benchmarks.raw,
				aaEvals: aaEvals.raw,
				frontierCode: frontierCode.raw,
				chart: chart.raw,
				plans: plans.raw,
			},
		};
	});
}

/** What the working tree's data changed since `ref`, and `ref`'s files. */
export function changesSince(ref: string) {
	return Effect.gen(function* () {
		const files = yield* TextFiles;
		const [base, current] = yield* Effect.all(
			[
				readTexts((file) => readGitFile(ref, file)),
				readTexts((file) => files.read(new URL(DATA_DIR + file, ROOT))),
			],
			{ concurrency: 2 },
		);
		return { changes: yield* compareTexts(ref, base, current), base };
	});
}

function briefcaseRatings(data: DataSnapshot) {
	return byPoint(
		data.aaEvals.rows.filter((row) => row.eval === "aa-briefcase"),
	);
}

/** The board's models, re-scored where both snapshots rate a point apart. A
 * point the board lacks has no task figures: the catalog's are the Index's. */
function importedBriefcaseModels(snapshot: DataSnapshot, other: DataSnapshot) {
	const models = byPoint(snapshot.chart.leaderboards["aa-briefcase"].models);
	const snapshotRatings = briefcaseRatings(snapshot);
	const otherRatings = briefcaseRatings(other);
	for (const [key, model] of byPoint(snapshot.benchmarks.models)) {
		const rating = snapshotRatings.get(key);
		const counterpart = otherRatings.get(key);
		if (rating && counterpart && rating.score !== counterpart.score) {
			const point = models.get(key) ?? {
				...model,
				costPerTaskUsd: null,
				tokensPerTask: null,
				secondsPerTask: null,
			};
			models.set(key, { ...point, score: rating.score });
		}
	}
	return [...models.values()];
}

/**
 * Overlays aa-evals.json Briefcase ratings onto the aa-briefcase board for
 * every catalog point rated on both sides, so the summary lists imported
 * moves. The result is not the shipped chart.
 */
function withImportedBriefcaseRatings(
	snapshot: DataSnapshot,
	other: DataSnapshot,
) {
	const { chart } = snapshot;
	const briefcase = {
		...chart.leaderboards["aa-briefcase"],
		models: importedBriefcaseModels(snapshot, other),
	};
	const leaderboards = { ...chart.leaderboards, "aa-briefcase": briefcase };
	return { ...snapshot, chart: { ...chart, leaderboards } };
}

/**
 * Decode errors name `ref:path` for the base copy and the path for current.
 * The base may predate the Terminal-Bench 4.1 rename, so its copy decodes
 * under the successor id; the current copy stays strict.
 */
export function compareTexts(ref: string, base: Texts, current: Texts) {
	return Effect.gen(function* () {
		const before = yield* decodeSnapshot(
			base,
			(file) => `${ref}:${DATA_DIR}${file}`,
			upgradeBaseEvals,
		);
		const after = yield* decodeSnapshot(
			current,
			(file) => DATA_DIR + file,
			keepAsWritten,
		);
		return summarizeDataChanges(
			withImportedBriefcaseRatings(before, after),
			withImportedBriefcaseRatings(after, before),
		);
	});
}

/** Puts `ref`'s generated files back, undoing a refresh that only refetched. */
export function restore(base: Texts) {
	return Effect.gen(function* () {
		const files = yield* TextFiles;
		for (const key of Struct.keys(GENERATED_FILES)) {
			yield* files.write(
				new URL(DATA_DIR + GENERATED_FILES[key], ROOT),
				base[key],
			);
		}
	});
}
