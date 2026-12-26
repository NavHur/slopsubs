// List-price changes on the intelligence board, per family or per effort.

import type { BenchmarkPoint, ChartData, FamilyId } from "./model";

export type ListPrice = { input: number | null; output: number | null };

export type PriceChange = {
	family: FamilyId;
	name: string;
	/** The effort whose price changed; null when every effort's did alike, or
	 * the family is newly shipped. */
	effortLabel: string | null;
	before: ListPrice;
	after: ListPrice;
};

type EffortPriceChange = {
	effortLabel: string;
	before: ListPrice;
	after: ListPrice;
};

const NO_PRICE: ListPrice = { input: null, output: null };

/** 2 for a price with both sides, 1 for one side, 0 for neither. */
function priceRank(price: ListPrice): number {
	return Number(price.input !== null) + Number(price.output !== null);
}

function listPrice(p: BenchmarkPoint): ListPrice {
	return { input: p.inputPricePerMTokUsd, output: p.outputPricePerMTokUsd };
}

function samePrice(a: ListPrice, b: ListPrice): boolean {
	return a.input === b.input && a.output === b.output;
}

type EffortPoints = ReadonlyMap<string, BenchmarkPoint>;

/** Each family's intelligence points, by effort. */
function familyPoints(chart: ChartData): Map<FamilyId, EffortPoints> {
	const families = new Map<FamilyId, Map<string, BenchmarkPoint>>();
	for (const p of chart.leaderboards.intelligence.models) {
		const efforts = families.get(p.family) ?? new Map<string, BenchmarkPoint>();
		efforts.set(p.effort, p);
		families.set(p.family, efforts);
	}
	return families;
}

/** The first point's price with both sides, else the most complete one. */
function bestPrice(points: Iterable<BenchmarkPoint>): ListPrice {
	let best = NO_PRICE;
	for (const p of points) {
		if (priceRank(listPrice(p)) > priceRank(best)) best = listPrice(p);
	}
	return best;
}

/** Efforts on both sides whose price changed. */
function effortPriceChanges(
	old: EffortPoints,
	fresh: EffortPoints,
): EffortPriceChange[] {
	return [...fresh].flatMap(([effort, now]) => {
		const was = old.get(effort);
		if (!was || samePrice(listPrice(was), listPrice(now))) return [];
		const { effortLabel } = now;
		return [{ effortLabel, before: listPrice(was), after: listPrice(now) }];
	});
}

/** Whether every effort on both sides moved from one price to the same other. */
function movedTogether(
	changed: readonly EffortPriceChange[],
	old: EffortPoints,
	fresh: EffortPoints,
): boolean {
	const shared = [...fresh.keys()].filter((effort) => old.has(effort));
	const [first] = changed;
	return (
		changed.length === shared.length &&
		changed.every(
			(c) =>
				samePrice(c.before, first.before) && samePrice(c.after, first.after),
		)
	);
}

function newFamilyPrice(
	family: FamilyId,
	name: string,
	fresh: EffortPoints,
): PriceChange[] {
	const after = bestPrice(fresh.values());
	if (!priceRank(after)) return [];
	return [{ family, name, effortLabel: null, before: NO_PRICE, after }];
}

function familyPriceChanges(
	family: FamilyId,
	old: EffortPoints | undefined,
	fresh: EffortPoints,
): PriceChange[] {
	const name = fresh.values().next().value?.name ?? family;
	if (!old) return newFamilyPrice(family, name, fresh);
	const changed = effortPriceChanges(old, fresh);
	if (!changed.length) return [];
	if (movedTogether(changed, old, fresh)) {
		return [{ family, name, ...changed[0], effortLabel: null }];
	}
	return changed.map(({ effortLabel, before, after }) => ({
		family,
		name,
		effortLabel,
		before,
		after,
	}));
}

/** A dropped family's catalog entry covers its prices, so only families on the
 * board after the refresh are compared. */
export function priceChanges(
	before: ChartData,
	after: ChartData,
): PriceChange[] {
	const old = familyPoints(before);
	return [...familyPoints(after)].flatMap(([family, fresh]) =>
		familyPriceChanges(family, old.get(family), fresh),
	);
}
