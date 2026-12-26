import { describe, expect, it } from "vite-plus/test";
import { rowKey } from "./aa-evals";
import {
	catalogOf,
	catalogPoint,
	type PriorRow,
	rowOf,
	run,
} from "./aa-task-figures-test-fixtures";
import {
	ALPHA,
	evalPagesOf,
	LISTING,
	modelRecord,
	SONNET,
} from "./aa-test-pages";

const OLD = { name: SONNET.slug, released: LISTING.releaseDate };
const NEW = { name: "Sonnet 1214", released: "2026-12-14" };

type Listed = typeof OLD;

/** Sonnet's key as AA lists it for a release, with no weighted costs. */
function sonnetAs({ name, released }: Listed) {
	return {
		...modelRecord(),
		name: `${name} (Max)`,
		releaseDate: released,
		intelligenceIndexCostPerTask: null,
	};
}

/** Runs with AA listing Sonnet's key as `onAa`, off the eval pages, and the
 * catalog as `inCatalog`. */
function runWith(onAa: Listed, inCatalog: Listed, prior: PriorRow[]) {
	const byFamily = catalogOf(ALPHA.slug);
	byFamily.set(SONNET.slug, [
		{ ...catalogPoint(SONNET.slug), ...inCatalog },
		{ ...catalogPoint(SONNET.slug, "low"), ...inCatalog },
	]);
	return run({
		models: [sonnetAs(onAa), modelRecord({ who: ALPHA })],
		evalPages: evalPagesOf({ who: ALPHA }),
		byFamily,
		prior,
	});
}

function priorRow(over: Partial<PriorRow> = {}): PriorRow {
	return {
		family: SONNET.slug,
		effort: "max",
		eval: "omniscience",
		release: OLD,
		score: 12,
		costPerTaskUsd: 1.5,
		tokensPerTask: 1000,
		secondsPerTask: 7.5,
		...over,
	};
}

describe("importAaEvals on a key AA and the catalog moved to a new release", () => {
	it("carries none of the old release's figures, and says so", () => {
		const { rows, carry, warnings } = runWith(NEW, NEW, [priorRow()]);
		expect(rowOf(rows, "omniscience")).toMatchObject({
			release: NEW,
			costPerTaskUsd: null,
			tokensPerTask: null,
			secondsPerTask: null,
		});
		expect([carry.costCarried, carry.figuresCarried]).toEqual([0, 0]);
		expect(warnings).toEqual([
			`${SONNET.slug}@max was ${SONNET.slug} (2026-10-23) and is now Sonnet 1214 (2026-12-14) on AA; carried none of its earlier task figures`,
		]);
	});

	it.each([
		["a corrected date", { ...OLD, released: "2026-10-24" }],
		["a different spelling", { ...OLD, name: "Sonnet 5.5" }],
	])("still carries figures across %s", (_, listed) => {
		const { rows, warnings } = runWith(listed, listed, [priorRow()]);
		expect(rowOf(rows, "omniscience")).toMatchObject({
			release: listed,
			costPerTaskUsd: 1.5,
			tokensPerTask: 1000,
		});
		expect(warnings).toEqual([]);
	});
});

describe("importAaEvals on a key only AA moved to a new release", () => {
	it("keeps every row of the release the catalog lists, and says so", () => {
		const prior = [priorRow({ effort: "low" }), priorRow()];
		const { rows, warnings } = runWith(NEW, OLD, prior);
		expect(rows.filter((r) => r.family === SONNET.slug)).toEqual(prior);
		expect(rows.some((r) => r.family === ALPHA.slug)).toBe(true);
		expect(warnings).toEqual([
			`${SONNET.slug}@max is Sonnet 1214 (2026-12-14) on AA, ${SONNET.slug} (2026-10-23) in benchmarks.json; left AA's out and kept the 2 eval rows of the listed release`,
		]);
	});

	it("keeps no row of a release or effort the catalog does not list", () => {
		const prior = [priorRow({ release: NEW }), priorRow({ effort: "high" })];
		const { rows } = runWith(NEW, OLD, prior);
		expect(rows.map(rowKey)).not.toContain(rowKey(priorRow()));
		expect(rows.some((r) => r.family === SONNET.slug)).toBe(false);
	});

	it("keeps the rows when AA has not scored the new release yet", () => {
		const { rows } = run({
			models: [
				{
					id: SONNET.id,
					slug: SONNET.slug,
					name: NEW.name,
					creator: { slug: "lab", name: "Lab" },
					...LISTING,
					releaseDate: NEW.released,
					release: { slug: SONNET.slug },
					effort: { slug: "max" },
					isReasoning: true,
					intelligenceIndex: null,
				},
				modelRecord({ who: ALPHA }),
			],
			evalPages: evalPagesOf({ who: ALPHA }),
			prior: [priorRow()],
		});
		expect(rowOf(rows, "omniscience")).toEqual(priorRow());
	});
});
