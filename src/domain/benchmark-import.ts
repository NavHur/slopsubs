// Builds benchmarks.json's points from slopalytics' bundle and AA's model
// pages, keeping the AA scores a reviewed refresh already shipped.

import { Data, Effect, Schema } from "effect";
import { readAaModelPages } from "./aa-model-pages";
import { aaSite } from "./aa-site";
import { extract } from "./bundle-literal";
import {
	CatalogMismatch,
	mergeCatalog,
	type SlopaPoint,
	slopaPoint,
	SlopalyticsDataset,
} from "./catalog";
import { Frontier } from "./model";

type BenchmarkImportInput = {
	/** Slopalytics' index bundle: the catalog, its frontier, and the figures
	 * AA's pages lack. */
	bundle: string;
	/** The HTML of AA's model pages. */
	modelPages: readonly string[];
	/** Shipped points: when AA matches their accepted scores, slopalytics may
	 * lag within the permitted score drift bound. */
	shipped: readonly Pick<SlopaPoint, "family" | "effort" | "score">[];
	/** Families a plan covers: their points must be on AA's pages. */
	coveredFamilies: ReadonlySet<string>;
	/** Accept a score gap a published AA regrade explains, as a warning. */
	allowScoreDrift: boolean;
	/** Publish an AA-only point with no cost from either source. */
	allowMissingCost: boolean;
};

const decodeCatalog = Schema.decodeUnknownEffect(SlopalyticsDataset);
const decodeFrontier = Schema.decodeUnknownEffect(Frontier);

/** Slopalytics' catalog literal, which opens with its fetch time. */
const CATALOG_LITERAL = /=\{fetchedAt:/;

/** The frontier is the first family-keyed literal of tiers, whichever model
 * leads it. */
const FRONTIER_LITERAL = /=\{"[\w.-]+":\{tier:/;

// ceiling: retire each mapping when slopalytics names its successor.
const FRONTIER_SUCCESSORS: Record<string, string> = {
	"gpt-6-2-astra": "gpt-6-3-astra",
};

class FrontierMovedOn extends Data.TaggedError("FrontierMovedOn")<{
	message: string;
}> {}

const withSuccessors = Effect.fnUntraced(function* (frontier: Frontier) {
	for (const [predecessor, successor] of Object.entries(FRONTIER_SUCCESSORS)) {
		if (successor in frontier)
			return yield* new FrontierMovedOn({
				message: `Slopalytics' frontier now names ${successor}. Please delete FRONTIER_SUCCESSORS["${predecessor}"].`,
			});
		if (!(predecessor in frontier))
			return yield* new FrontierMovedOn({
				message: `Slopalytics' frontier names neither ${predecessor} nor ${successor}. Ask a maintainer to decide the tier and colour for ${successor} before removing the mapping.`,
			});
	}
	return Object.fromEntries(
		Object.entries(frontier).map(([family, entry]) => [
			FRONTIER_SUCCESSORS[family] ?? family,
			entry,
		]),
	);
});

/**
 * The benchmark points to write, the frontier, and the merge's notes: models
 * left out, warnings, and AA-only points without cost.
 *
 * Fails when the bundle or a page does not read, when AA and slopalytics
 * disagree beyond what `mergeCatalog` tolerates, or when an AA-only point has
 * no cost and `allowMissingCost` is off.
 */
export const importBenchmarks = Effect.fnUntraced(function* (
	input: BenchmarkImportInput,
) {
	const catalog = yield* decodeCatalog(
		yield* extract(input.bundle, CATALOG_LITERAL),
	);
	const frontier = yield* decodeFrontier(
		yield* extract(input.bundle, FRONTIER_LITERAL),
	);
	const slopa = catalog.models.map(slopaPoint);
	const aa = aaSite(yield* readAaModelPages(input.modelPages, slopa));
	const merged = yield* mergeCatalog(aa.models, slopa, {
		coveredFamilies: input.coveredFamilies,
		siteCosts: aa.costs,
		allowScoreDrift: input.allowScoreDrift,
		acceptedPoints: input.shipped,
	});
	if (merged.missingCost.length && !input.allowMissingCost)
		return yield* new CatalogMismatch({
			message:
				`AA lists ${merged.missingCost.join(", ")} with no cost data from slopalytics or AA's site. ` +
				"Update the bundle, or pass --allow-missing-cost to publish them as " +
				'"No cost data".',
		});
	return { frontier: yield* withSuccessors(frontier), ...merged };
});
