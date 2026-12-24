// Merges AA's site (scores, prices, releases, per-task figures) and slopalytics
// (the catalog and what AA lacks) into src/data/benchmarks.json.

import { Clock, Data, Effect, Layer, Schema, Console } from "effect";
import { FetchHttpClient } from "effect/http";
import { importBenchmarks } from "../src/domain/benchmark-import.ts";
import { BenchmarkDatasetSchema } from "../src/domain/model.ts";
import { loadAaPages } from "./aa-page.ts";
import { parseArgs } from "./benchmark-args.ts";
import { readJsonFile, TextFiles } from "./effects/files.ts";
import { getText } from "./effects/http.ts";
import { COVERED_FAMILIES } from "./plan-families.ts";

const SITE = "https://slopalytics.com";
const OUTPUT = new URL("../src/data/benchmarks.json", import.meta.url);

class MissingIndexBundle extends Data.TaggedError("MissingIndexBundle") {
	override get message() {
		return `No index bundle referenced from ${SITE}`;
	}
}

function loadBundle(path: string | undefined) {
	return Effect.gen(function* () {
		const files = yield* TextFiles;
		if (path) return yield* files.read(path);
		const html = yield* getText(SITE);
		const script = html.match(/\/assets\/index-[\w-]+\.js/)?.[0];
		if (!script) return yield* new MissingIndexBundle();
		return yield* getText(SITE + script);
	});
}

const logCatalogNotes = Effect.fnUntraced(function* (
	merged: Effect.Success<ReturnType<typeof importBenchmarks>>,
) {
	if (merged.unlisted.length)
		yield* Console.log(
			`Left out ${merged.unlisted.length} catalog models whose release AA no longer lists there and no plan covers: ${merged.unlisted.join(", ")}`,
		);
	if (merged.skipped.length)
		yield* Console.log(
			`Left out ${merged.skipped.length} AA models no plan covers: ${merged.skipped.join(", ")}`,
		);
	for (const warning of merged.warnings)
		yield* Console.warn(`warning: ${warning}`);
	if (merged.missingCost.length)
		yield* Console.warn(`No cost data yet: ${merged.missingCost.join(", ")}`);
});

/** Merges the bundle and model pages over the shipped catalog. */
const mergeSources = Effect.gen(function* () {
	const args = yield* parseArgs(process.argv.slice(2));
	const bundle = yield* loadBundle(args.bundle);
	const pages = yield* loadAaPages(COVERED_FAMILIES, args.html);
	const shipped = yield* readJsonFile(BenchmarkDatasetSchema, OUTPUT);
	const merged = yield* importBenchmarks({
		bundle,
		modelPages: pages,
		shipped: shipped.models,
		coveredFamilies: COVERED_FAMILIES,
		allowScoreDrift: args.allowScoreDrift,
		allowMissingCost: args.allowMissingCost,
	});
	return { merged, pageCount: pages.length };
});

const main = Effect.gen(function* () {
	const files = yield* TextFiles;
	const { merged, pageCount } = yield* mergeSources;
	const output = {
		fetchedAt: new Date(yield* Clock.currentTimeMillis).toISOString(),
		source:
			"Artificial Analysis website (scores, prices, releases, cost, tokens and time per task); Slopalytics (catalog, and figures AA's site lacks)",
		frontier: merged.frontier,
		models: merged.models,
	};
	// Validate, but write `output`: the schema omits released, variant and open.
	yield* Schema.decodeUnknownEffect(BenchmarkDatasetSchema)(output);
	yield* files.write(OUTPUT, `${JSON.stringify(output, null, 2)}\n`);
	yield* Console.log(
		`Wrote ${merged.models.length} benchmark points, ${Object.keys(merged.frontier).length} frontier families, from ${pageCount} AA model pages`,
	);
	yield* logCatalogNotes(merged);
});

await Effect.runPromise(
	main.pipe(
		Effect.provide(Layer.mergeAll(TextFiles.layer, FetchHttpClient.layer)),
	),
);
