import { describe, expect, it } from "vite-plus/test";
import { rowKey } from "./aa-evals";
import {
	catalogOf,
	catalogPoint,
	priorRow,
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
import { AA_EVAL_IDS } from "./enums";

const OLD = { name: SONNET.slug, released: LISTING.releaseDate };
const NEW = { name: "Sonnet 1214", released: "2026-12-14" };

type Listed = typeof OLD;

/** Every eval score left out, as AA lists a release it has not scored. */
const UNSCORED = Object.fromEntries(
	Object.keys(SONNET.scores).map((key) => [key, null]),
);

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
});

describe("importAaEvals on a new release AA has not scored", () => {
	it("keeps the rows of the listed release", () => {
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

	it("keeps them too when that is the only family", () => {
		const byFamily = catalogOf(SONNET.slug);
		const { rows } = run({
			models: [{ ...sonnetAs(NEW), intelligenceIndex: null, ...UNSCORED }],
			evalPages: new Map(),
			byFamily,
			prior: [priorRow()],
		});
		expect(rows).toEqual([priorRow()]);
	});

	it("keeps them when every eval page is read and lists none of it", () => {
		const { rows } = run({
			models: [{ ...sonnetAs(NEW), intelligenceIndex: null, ...UNSCORED }],
			evalPages: evalPagesOf({ who: ALPHA }),
			byFamily: catalogOf(SONNET.slug),
			prior: [priorRow()],
		});
		expect(rows).toEqual([priorRow()]);
	});
});

/** Sonnet's key at `effort`, listed by AA as `onAa`. */
function sonnetAt(effort: string, onAa: Listed) {
	return {
		...sonnetAs(onAa),
		id: effort === "max" ? SONNET.id : "10000000-0000-0000-0000-000000000000",
		slug: `${SONNET.slug}-${effort}`,
		name: `${onAa.name} (${effort})`,
		effort: { slug: effort },
	};
}

/** Runs with the catalog listing Sonnet's efforts as given, beside Alpha
 * unless `alone`. */
function runEfforts(
	onAa: Record<string, Listed>,
	inCatalog: Partial<Record<"default" | "low" | "max", Listed>>,
	prior: PriorRow[],
	alone = false,
) {
	const byFamily = catalogOf(...(alone ? [] : [ALPHA.slug]));
	byFamily.set(
		SONNET.slug,
		(["default", "low", "max"] as const).flatMap((effort) => {
			const listed = inCatalog[effort];
			return listed
				? [{ ...catalogPoint(SONNET.slug, effort), ...listed }]
				: [];
		}),
	);
	const sonnets = Object.entries(onAa).map(([effort, listed]) =>
		sonnetAt(effort, listed),
	);
	return run({
		models: alone ? sonnets : [...sonnets, modelRecord({ who: ALPHA })],
		evalPages: alone ? new Map() : evalPagesOf({ who: ALPHA }),
		byFamily,
		prior,
	});
}

function sonnetRows(rows: ReturnType<typeof run>["rows"], effort: string) {
	return rows.filter((r) => r.family === SONNET.slug && r.effort === effort);
}

describe("importAaEvals on a family AA lists under two releases", () => {
	it("keeps AA's rows when only an unlisted effort is another release", () => {
		const { rows, warnings } = runEfforts(
			{ max: OLD, low: NEW },
			{ max: OLD },
			[priorRow({ score: 12 })],
		);
		expect(sonnetRows(rows, "max")).toHaveLength(AA_EVAL_IDS.length);
		expect(warnings).toEqual([]);
	});

	it("keeps AA's rows at an effort that agrees with the catalog", () => {
		const { rows } = runEfforts(
			{ low: NEW, max: NEW },
			{ low: NEW, max: OLD },
			[priorRow({ effort: "low", release: NEW }), priorRow()],
		);
		expect(sonnetRows(rows, "low")).toHaveLength(AA_EVAL_IDS.length);
		expect(sonnetRows(rows, "max")).toEqual([priorRow()]);
	});

	it("files a matching effort under a sole default once", () => {
		const prior = [priorRow({ effort: "default" })];
		const { rows, warnings } = runEfforts(
			{ max: OLD, low: NEW },
			{ default: OLD },
			prior,
		);
		expect(sonnetRows(rows, "default")).toHaveLength(AA_EVAL_IDS.length);
		expect(warnings).toEqual([]);
	});

	it("names the catalog's place, and counts the kept rows as carried", () => {
		const prior = [priorRow({ effort: "default" })];
		const { carry, warnings } = runEfforts(
			{ max: NEW },
			{ default: OLD },
			prior,
		);
		expect(warnings).toEqual([
			`${SONNET.slug}@default is Sonnet 1214 (2026-12-14) on AA, ${SONNET.slug} (2026-10-23) in benchmarks.json; left AA's out and kept the 1 eval row of the listed release`,
		]);
		expect([carry.costCarried, carry.figuresCarried]).toEqual([1, 1]);
	});

	it("keeps the rows when every catalog family's key was reused", () => {
		const { rows } = runEfforts({ max: NEW }, { max: OLD }, [priorRow()], true);
		expect(rows).toEqual([priorRow()]);
	});
});
