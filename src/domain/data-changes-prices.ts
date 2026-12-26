// List-price changes on the intelligence board, per family or per effort.

import type { BenchmarkPoint, ChartData, FamilyId } from "./model";

export type ListPrice = { input: number | null; output: number | null };

export type PriceChange = {
	family: FamilyId;
	name: string;
	/** The effort whose price changed; null when every effort's did alike. */
	effortLabel: string | null;
	before: ListPrice;
	after: ListPrice;
};

type EffortPriceChange = {
	effort: string;
	effortLabel: string;
	before: ListPrice;
	after: ListPrice;
};

const NO_PRICE: ListPrice = { input: null, output: null };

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

/** Efforts whose price changed; one on a single side moves from or to none. */
function effortPriceChanges(
	old: EffortPoints,
	fresh: EffortPoints,
): EffortPriceChange[] {
	return [...new Map([...old, ...fresh])].flatMap(([effort, point]) => {
		const was = old.get(effort);
		const now = fresh.get(effort);
		const before = was ? listPrice(was) : NO_PRICE;
		const after = now ? listPrice(now) : NO_PRICE;
		if (samePrice(before, after)) return [];
		const { effortLabel } = point;
		return [{ effort, effortLabel, before, after }];
	});
}

/** Whether every change went from one price to the same other and, for a family
 * already shipped, the changes are exactly its efforts on both sides. */
function movedTogether(
	changed: readonly EffortPriceChange[],
	old: EffortPoints,
	fresh: EffortPoints,
): boolean {
	const shared = [...fresh.keys()].filter((effort) => old.has(effort));
	const [first] = changed;
	const coversShared =
		changed.length === shared.length &&
		changed.every((c) => old.has(c.effort) && fresh.has(c.effort));
	return (
		(old.size === 0 || coversShared) &&
		changed.every(
			(c) =>
				samePrice(c.before, first.before) && samePrice(c.after, first.after),
		)
	);
}

function familyPriceChanges(
	family: FamilyId,
	old: EffortPoints,
	fresh: EffortPoints,
): PriceChange[] {
	const name = fresh.values().next().value?.name ?? family;
	const changed = effortPriceChanges(old, fresh);
	if (!changed.length) return [];
	if (movedTogether(changed, old, fresh)) {
		const [{ before, after }] = changed;
		return [{ family, name, effortLabel: null, before, after }];
	}
	return changed.map(({ effortLabel, before, after }) => ({
		family,
		name,
		effortLabel,
		before,
		after,
	}));
}

/** Only families on the board after the refresh are compared; one that left it
 * ships no price. */
export function priceChanges(
	before: ChartData,
	after: ChartData,
): PriceChange[] {
	const old = familyPoints(before);
	return [...familyPoints(after)].flatMap(([family, fresh]) =>
		familyPriceChanges(family, old.get(family) ?? new Map(), fresh),
	);
}
