// Merges AA's website (scores, prices, releases, cost/tokens/time per task)
// and slopalytics (the catalog, and figures AA's site lacks) into
// src/data/benchmarks.json.

import { Clock, Data, Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { importBenchmarks } from "../src/domain/benchmark-import.ts";
import { BenchmarkDataset } from "../src/domain/model.ts";
import { loadAaPages } from "./aa-page.ts";
import { parseArgs } from "./benchmark-args.ts";
import { readJsonFile, TextFiles } from "./effects/files.ts";
import { getText } from "./effects/http.ts";
import { COVERED_FAMILIES } from "./plan-families.ts";

const SITE = "https://slopalytics.com";
const OUTPUT = new URL("../src/data/benchmarks.json", import.meta.url);

/**
 * Frontier families slopalytics still names by a predecessor, keyed by that
 * predecessor. The successor takes its tier, colour and place in the order.
 * ceiling: a stopgap until slopalytics' frontier names the successor; the
 * import then fails here, and the entry should be deleted.
 */
const FRONTIER_SUCCESSORS: Record<string, string> = {
	"gpt-6-2-astra": "gpt-6-3-astra",
};

class FrontierMovedOn extends Data.TaggedError("FrontierMovedOn")<{
	predecessor: string;
}> {
	override get message() {
		return `Slopalytics' frontier has moved past ${this.predecessor}; delete FRONTIER_SUCCESSORS["${this.predecessor}"].`;
	}
}

function withSuccessors<T>(frontier: Readonly<Record<string, T>>) {
	return Effect.gen(function* () {
		for (const [predecessor, successor] of Object.entries(FRONTIER_SUCCESSORS))
			if (!(predecessor in frontier) || successor in frontier)
				return yield* new FrontierMovedOn({ predecessor });
		return Object.fromEntries(
			Object.entries(frontier).map(([family, entry]) => [
				FRONTIER_SUCCESSORS[family] ?? family,
				entry,
			]),
		);
	});
}

class MissingIndexBundle extends Data.TaggedError("MissingIndexBundle")<{}> {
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

function logCatalogNotes(
	merged: Effect.Success<ReturnType<typeof importBenchmarks>>,
) {
	if (merged.unlisted.length)
		console.log(
			`Left out ${merged.unlisted.length} catalog models AA no longer lists and no plan covers: ${merged.unlisted.join(", ")}`,
		);
	if (merged.skipped.length)
		console.log(
			`Left out ${merged.skipped.length} AA models no plan covers: ${merged.skipped.join(", ")}`,
		);
	for (const warning of merged.warnings) console.warn(`warning: ${warning}`);
	if (merged.missingCost.length)
		console.warn(`No cost data yet: ${merged.missingCost.join(", ")}`);
}

const main = Effect.gen(function* () {
	const files = yield* TextFiles;
	const args = yield* parseArgs(process.argv.slice(2));
	const bundle = yield* loadBundle(args.bundle);
	const pages = yield* loadAaPages(COVERED_FAMILIES, args.html);
	const shipped = yield* readJsonFile(BenchmarkDataset, OUTPUT);
	const merged = yield* importBenchmarks({
		bundle,
		modelPages: pages,
		shipped: shipped.models,
		coveredFamilies: COVERED_FAMILIES,
		allowScoreDrift: args.allowScoreDrift,
		allowMissingCost: args.allowMissingCost,
	});
	const output = {
		fetchedAt: new Date(yield* Clock.currentTimeMillis).toISOString(),
		source:
			"Artificial Analysis website (scores, prices, releases, cost, tokens and time per task); Slopalytics (catalog, and figures AA's site lacks)",
		frontier: yield* withSuccessors(merged.frontier),
		models: merged.models,
	};
	// Validate, but write `output`: the schema omits released, variant and open.
	yield* Schema.decodeUnknownEffect(BenchmarkDataset)(output);
	yield* files.write(OUTPUT, `${JSON.stringify(output, null, 2)}\n`);
	console.log(
		`Wrote ${merged.models.length} benchmark points, ${Object.keys(merged.frontier).length} frontier families, from ${pages.length} AA model pages`,
	);
	logCatalogNotes(merged);
});

await Effect.runPromise(
	main.pipe(
		Effect.provide(Layer.mergeAll(TextFiles.layer, FetchHttpClient.layer)),
	),
);
