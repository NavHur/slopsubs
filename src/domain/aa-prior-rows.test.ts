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

type Efforts = Partial<Record<"default" | "low" | "max", Listed>>;

/** AA's Sonnet models by effort, and the catalog's points for them. */
function sonnetEfforts(onAa: Record<string, Listed>, inCatalog: Efforts) {
	return {
		sonnets: Object.entries(onAa).map(([effort, listed]) =>
			sonnetAt(effort, listed),
		),
		points: (["default", "low", "max"] as const).flatMap((effort) => {
			const listed = inCatalog[effort];
			return listed
				? [{ ...catalogPoint(SONNET.slug, effort), ...listed }]
				: [];
		}),
	};
}

/** Runs with the catalog listing Sonnet's efforts as given, beside Alpha. */
function runEfforts(
	onAa: Record<string, Listed>,
	inCatalog: Efforts,
	prior: PriorRow[],
) {
	const { sonnets, points } = sonnetEfforts(onAa, inCatalog);
	return run({
		models: [...sonnets, modelRecord({ who: ALPHA })],
		evalPages: evalPagesOf({ who: ALPHA }),
		byFamily: catalogOf(ALPHA.slug).set(SONNET.slug, points),
		prior,
	});
}

/** As `runEfforts`, with Sonnet the only family and no eval page. */
function runSonnetOnly(
	onAa: Record<string, Listed>,
	inCatalog: Efforts,
	prior: PriorRow[],
) {
	const { sonnets, points } = sonnetEfforts(onAa, inCatalog);
	return run({
		models: sonnets,
		evalPages: new Map(),
		byFamily: catalogOf().set(SONNET.slug, points),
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
			`${SONNET.slug}@max is Sonnet 1214 (2026-12-14) on AA, ${SONNET.slug} (2026-10-23) at ${SONNET.slug}@default in benchmarks.json; left AA's out and kept the 1 eval row of the listed release`,
		]);
		expect([carry.costCarried, carry.figuresCarried]).toEqual([1, 1]);
	});

	it("keeps the rows when every catalog family's key was reused", () => {
		const { rows } = runSonnetOnly({ max: NEW }, { max: OLD }, [priorRow()]);
		expect(rows).toEqual([priorRow()]);
	});
});

/** The warning's listing for an effort both AA and the catalog list. */
function movedListing(effort: string) {
	return `${SONNET.slug}@${effort} is Sonnet 1214 (2026-12-14) on AA, ${SONNET.slug} (2026-10-23) in benchmarks.json`;
}

describe("importAaEvals on a key that moved at several efforts", () => {
	it.each(["max", "low", "none"])(
		"leaves a new release at default and %s out of a sole default",
		(effort) => {
			const prior = [priorRow({ effort: "default" })];
			const { rows, warnings } = runEfforts(
				{ default: NEW, [effort]: NEW },
				{ default: OLD },
				prior,
			);
			expect(rows.filter((r) => r.family === SONNET.slug)).toEqual(prior);
			expect(warnings).toEqual([
				`${SONNET.slug}@default is Sonnet 1214 (2026-12-14) on AA, ${SONNET.slug} (2026-10-23) in benchmarks.json; left AA's out and kept the 1 eval row of the listed release`,
			]);
		},
	);

	it("names every effort that moved", () => {
		const prior = [priorRow({ effort: "low" }), priorRow()];
		const { warnings } = runEfforts(
			{ max: NEW, low: NEW },
			{ max: OLD, low: OLD },
			prior,
		);
		expect(warnings).toEqual([
			`${movedListing("max")}; ${movedListing("low")}; left AA's out and kept the 2 eval rows of the listed release`,
		]);
	});

	it("names the first catalog place for a lone unlisted effort, keeping both", () => {
		const prior = [priorRow({ effort: "default" }), priorRow()];
		const { rows, warnings } = runEfforts(
			{ none: NEW },
			{ default: OLD, max: OLD },
			prior,
		);
		expect(rows.filter((r) => r.family === SONNET.slug)).toEqual(prior);
		expect(warnings).toEqual([
			`${SONNET.slug}@none is Sonnet 1214 (2026-12-14) on AA, ${SONNET.slug} (2026-10-23) at ${SONNET.slug}@default in benchmarks.json; left AA's out and kept the 2 eval rows of the listed release`,
		]);
	});
});
