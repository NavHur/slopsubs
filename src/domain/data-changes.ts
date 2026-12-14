// What a data refresh changed, in the terms a reviewer checks: models added or
// removed, scores that moved, list prices, and plan value multiples.

import { BENCHMARK_IDS, type BenchmarkId } from "./enums";
import type {
	AaEvalsDataset,
	BenchmarkDataset,
	BenchmarkPoint,
	ChartData,
	FamilyId,
	FrontierCodeDataset,
	LimitSample,
	Plan,
	PlanId,
} from "./model";
import { type PrintedScore, printedScore } from "./rounding";
import { planValue } from "./value";

/** Value multiples within this fraction of each other count as unchanged. */
const MIN_VALUE_RATIO_DELTA = 0.001;

/** The generated files a refresh rewrites, by snapshot field. */
export const GENERATED_FILES = {
	benchmarks: "benchmarks.json",
	aaEvals: "aa-evals.json",
	frontierCode: "frontiercode.json",
	chart: "chart-benchmarks.json",
	plans: "plans.json",
} as const;
export type GeneratedField = keyof typeof GENERATED_FILES;
export type GeneratedFile = (typeof GENERATED_FILES)[GeneratedField];

/**
 * Every generated data file, parsed, plus the samples plan values use. `raw`
 * holds each file's JSON as written, since parsing drops fields the schema
 * does not name.
 */
export type DataSnapshot = {
	benchmarks: BenchmarkDataset;
	aaEvals: AaEvalsDataset;
	frontierCode: FrontierCodeDataset;
	chart: ChartData;
	plans: readonly Plan[];
	samples: readonly LimitSample[];
	raw: Readonly<Record<GeneratedField, unknown>>;
};

export type FamilyChange = { family: FamilyId; name: string };

type ScoredPoint = {
	benchmark: BenchmarkId;
	family: FamilyId;
	name: string;
	effortLabel: string;
};

/** A point whose printed score changed, appeared or went away. Scores are as
 * printed (`printedScore`); a move is the `printedScoreGap` between its two
 * printed scores. */
export type ScoreChange = ScoredPoint &
	(
		| { kind: "moved"; before: PrintedScore; after: PrintedScore }
		| { kind: "new"; after: PrintedScore }
		| { kind: "unscored"; before: PrintedScore }
	);

type ListPrice = { input: number | null; output: number | null };

export type PriceChange = {
	family: FamilyId;
	name: string;
	before: ListPrice;
	after: ListPrice;
};

/** A plan's value multiple for one family; null where it had none. */
export type ValueChange = {
	planId: PlanId;
	label: string;
	family: FamilyId;
	/** The family's display name. */
	name: string;
	before: number | null;
	after: number | null;
};

export type DataChanges = {
	/** Families in the benchmarks.json catalog: Slopalytics points, plus AA-only
	 * models on a plan. */
	familiesAdded: FamilyChange[];
	familiesRemoved: FamilyChange[];
	/** Shipped scores whose printed value changed, and points that appeared
	 * or lost their score. */
	scores: ScoreChange[];
	/** List prices of the families the site ships. */
	prices: PriceChange[];
	planValues: ValueChange[];
	/** Files whose content changed beyond their fetch timestamps. */
	changedFiles: GeneratedFile[];
	/** Files whose only change is their fetch timestamps. */
	refetchedFiles: GeneratedFile[];
};

/** Whether anything beyond fetch timestamps changed. */
export function hasDataChanges(changes: DataChanges): boolean {
	return changes.changedFiles.length > 0;
}

export function summarizeDataChanges(
	before: DataSnapshot,
	after: DataSnapshot,
): DataChanges {
	const families = familyChanges(before.benchmarks, after.benchmarks);
	const catalogChanged = new Set(
		[...families.familiesAdded, ...families.familiesRemoved].map(
			(f) => f.family,
		),
	);
	return {
		...families,
		scores: BENCHMARK_IDS.flatMap((id) =>
			scoreChanges(id, before, after, catalogChanged),
		),
		prices: priceChanges(before.chart, after.chart),
		planValues: valueChanges(before, after),
		...fileChanges(before, after),
	};
}

function familyNames(dataset: BenchmarkDataset): Map<FamilyId, string> {
	return new Map(dataset.models.map((m) => [m.family, m.name]));
}

function missingFrom(
	from: Map<FamilyId, string>,
	other: Map<FamilyId, string>,
): FamilyChange[] {
	return [...from]
		.filter(([family]) => !other.has(family))
		.map(([family, name]) => ({ family, name }));
}

function familyChanges(before: BenchmarkDataset, after: BenchmarkDataset) {
	const old = familyNames(before);
	const fresh = familyNames(after);
	return {
		familiesAdded: missingFrom(fresh, old),
		familiesRemoved: missingFrom(old, fresh),
	};
}

function byPoint<T extends Pick<BenchmarkPoint, "family" | "effort">>(
	points: readonly T[],
) {
	return new Map(points.map((p) => [`${p.family}@${p.effort}`, p]));
}

function printedOrNull(score: number | null) {
	return score === null ? null : printedScore(score);
}

/** How a point's score changed as printed; null when it prints the same. */
function scoreChange(
	point: ScoredPoint,
	was: number | null,
	now: number | null,
): ScoreChange | null {
	const before = printedOrNull(was);
	const after = printedOrNull(now);
	if (after === null) {
		return before === null ? null : { ...point, kind: "unscored", before };
	}
	if (before === null) return { ...point, kind: "new", after };
	if (before === after) return null;
	return { ...point, kind: "moved", before, after };
}

function briefcaseRatings(snapshot: DataSnapshot) {
	return byPoint(
		snapshot.aaEvals.rows.filter((row) => row.eval === "aa-briefcase"),
	);
}

function includeImportedMoves(
	before: DataSnapshot,
	after: DataSnapshot,
	old: Map<string, BenchmarkPoint>,
	fresh: Map<string, BenchmarkPoint>,
) {
	const was = briefcaseRatings(before);
	const now = briefcaseRatings(after);
	for (const [key, model] of byPoint(after.benchmarks.models)) {
		const previous = was.get(key);
		const current = now.get(key);
		if (!previous || !current || previous.score === current.score) continue;
		old.set(key, { ...model, score: previous.score });
		fresh.set(key, { ...model, score: current.score });
	}
}

/** A family added to or dropped from the catalog has its own catalog entry,
 * so its points are skipped here. */
function scoreChanges(
	benchmark: BenchmarkId,
	before: DataSnapshot,
	after: DataSnapshot,
	catalogChanged: ReadonlySet<FamilyId>,
): ScoreChange[] {
	const old = byPoint(before.chart.leaderboards[benchmark].models);
	const fresh = byPoint(after.chart.leaderboards[benchmark].models);
	if (benchmark === "aa-briefcase")
		includeImportedMoves(before, after, old, fresh);
	return [...new Map([...old, ...fresh])].flatMap(([key, point]) => {
		if (catalogChanged.has(point.family)) return [];
		const { family, name, effortLabel } = point;
		const change = scoreChange(
			{ benchmark, family, name, effortLabel },
			old.get(key)?.score ?? null,
			fresh.get(key)?.score ?? null,
		);
		return change ? [change] : [];
	});
}

/** 2 for a price with both sides, 1 for one side, 0 for neither. */
function priceRank(price: ListPrice): number {
	return Number(price.input !== null) + Number(price.output !== null);
}

/** Each family's list price: one point's, the first with both prices, else one. */
function listPrices(chart: ChartData) {
	const prices = new Map<FamilyId, { name: string; price: ListPrice }>();
	for (const p of chart.leaderboards.intelligence.models) {
		const price = {
			input: p.inputPricePerMTokUsd,
			output: p.outputPricePerMTokUsd,
		};
		const seen = prices.get(p.family);
		if (!seen || priceRank(price) > priceRank(seen.price)) {
			prices.set(p.family, { name: p.name, price });
		}
	}
	return prices;
}

/** A family on one side of the intelligence board only is newly shipped or dropped. */
function priceChanges(before: ChartData, after: ChartData): PriceChange[] {
	const old = listPrices(before);
	return [...listPrices(after)].flatMap(([family, { name, price }]) => {
		const was = old.get(family)?.price;
		if (!was) return [];
		if (was.input === price.input && was.output === price.output) return [];
		return [{ family, name, before: was, after: price }];
	});
}

/** Every plan's value multiple per family, keyed "plan@family". */
function valueMultiples(snapshot: DataSnapshot) {
	const values = new Map<
		string,
		Omit<ValueChange, "before" | "after" | "name">
	>();
	const multiples = new Map<string, number>();
	for (const plan of snapshot.plans) {
		const value = planValue(plan, snapshot.samples);
		for (const family of plan.families) {
			const key = `${plan.id}@${family}`;
			values.set(key, { planId: plan.id, label: plan.label, family });
			const multiple = value.families.get(family)?.valueMultiple;
			if (multiple !== undefined) multiples.set(key, multiple);
		}
	}
	return { values, multiples };
}

function sameValue(a: number | null, b: number | null): boolean {
	if (a === null || b === null) return a === b;
	return Math.abs(a - b) <= MIN_VALUE_RATIO_DELTA * Math.max(a, b);
}

function valueChanges(
	before: DataSnapshot,
	after: DataSnapshot,
): ValueChange[] {
	const old = valueMultiples(before);
	const fresh = valueMultiples(after);
	const values = new Map([...old.values, ...fresh.values]);
	const names = new Map([
		...familyNames(before.benchmarks),
		...familyNames(after.benchmarks),
	]);
	return [...values].flatMap(([key, plan]) => {
		const was = old.multiples.get(key) ?? null;
		const now = fresh.multiples.get(key) ?? null;
		if (sameValue(was, now)) return [];
		const name = names.get(plan.family) ?? plan.family;
		return [{ ...plan, name, before: was, after: now }];
	});
}

/** The value as JSON with every fetch timestamp left out. */
function withoutTimestamps(value: unknown): string {
	return JSON.stringify(value, (key, field: unknown) =>
		key === "fetchedAt" ? undefined : field,
	);
}

/** Compares the files as written, so fields the schema drops still count. */
function fileChanges(
	{ raw: before }: DataSnapshot,
	{ raw: after }: DataSnapshot,
) {
	const files = Object.entries(GENERATED_FILES) as [
		GeneratedField,
		GeneratedFile,
	][];
	const changedBeyondTimestamps = ([field]: (typeof files)[number]) =>
		withoutTimestamps(before[field]) !== withoutTimestamps(after[field]);
	const textChanged = ([field]: (typeof files)[number]) =>
		JSON.stringify(before[field]) !== JSON.stringify(after[field]);
	return {
		changedFiles: files.filter(changedBeyondTimestamps).map(([, file]) => file),
		refetchedFiles: files
			.filter((f) => textChanged(f) && !changedBeyondTimestamps(f))
			.map(([, file]) => file),
	};
}
