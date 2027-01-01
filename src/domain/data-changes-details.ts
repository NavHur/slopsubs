// The changes a refresh summary lists beside scores, prices and plan values:
// task figures, the frontier, model identities and plan fields.

import { Equal, Record } from "effect";
import { BENCHMARK_IDS, type BenchmarkId } from "./enums";
import type {
	BenchmarkDataset,
	BenchmarkPoint,
	ChartData,
	FamilyId,
	Frontier,
	Plan,
	PlanId,
} from "./model";
import { type PlaceKey, placeKey } from "./release-identity";

/** A task figure moving by more than this factor either way is listed. */
export const LISTED_TASK_FIGURE_RATIO = 1.5;

const TASK_FIGURES = ["cost", "tokens", "time"] as const;
export type TaskFigure = (typeof TASK_FIGURES)[number];

const FIGURE_FIELDS = {
	cost: "costPerTaskUsd",
	tokens: "tokensPerTask",
	time: "secondsPerTask",
} as const satisfies Record<TaskFigure, keyof BenchmarkPoint>;

export type FigureMove = {
	figure: TaskFigure;
	before: number | null;
	after: number | null;
};

/** A point on one board whose cost, tokens or time per task moved past
 * `LISTED_TASK_FIGURE_RATIO`, appeared or went away. */
export type TaskFigureChange = {
	benchmark: BenchmarkId;
	family: FamilyId;
	name: string;
	effortLabel: string;
	figures: FigureMove[];
	/** The largest factor among figures on both sides, Infinity from or to zero
	 * or across signs; 0 when every figure appeared or went away. */
	ratio: number;
};

type FrontierEntry = Frontier[string];

export type FrontierChange = {
	family: string;
	name: string;
	before: FrontierEntry | null;
	after: FrontierEntry | null;
};

const IDENTITY_FIELDS = [
	"name",
	"lab",
	"labName",
	"effortLabel",
	"effortOrder",
	"deprecated",
] as const satisfies readonly (keyof BenchmarkPoint)[];

export type IdentityMove = {
	field: (typeof IDENTITY_FIELDS)[number];
	before: string;
	after: string;
};

/** Points of one family whose name, lab, effort label or order, or deprecation
 * changed the same way. */
export type IdentityChange = {
	family: FamilyId;
	/** The family's name after the refresh. */
	name: string;
	efforts: string[];
	moves: IdentityMove[];
};

export type PlanFieldChange = {
	planId: PlanId;
	label: string;
} & (
	| { kind: "changed"; fields: string[] }
	| { kind: "added" }
	| { kind: "removed" }
);

/** Points by catalog place. */
export function byPoint<T extends Pick<BenchmarkPoint, "family" | "effort">>(
	points: readonly T[],
): Map<PlaceKey, T> {
	return new Map(points.map((p) => [placeKey(p.family, p.effort), p]));
}

/** The factor between two magnitudes; Infinity when one side is missing or
 * zero, or the sign flipped. */
function figureRatio(was: number | null, now: number | null): number {
	if (was === now) return 1;
	if (was === null || now === null || was * now <= 0) return Infinity;
	const [a, b] = [Math.abs(was), Math.abs(now)];
	return Math.max(a, b) / Math.min(a, b);
}

function ratedMove(
	figure: TaskFigure,
	was: BenchmarkPoint | undefined,
	now: BenchmarkPoint | undefined,
) {
	const before = was?.[FIGURE_FIELDS[figure]] ?? null;
	const after = now?.[FIGURE_FIELDS[figure]] ?? null;
	return {
		move: { figure, before, after },
		ratio: figureRatio(before, after),
	};
}

function pointFigureChange(
	benchmark: BenchmarkId,
	point: BenchmarkPoint,
	was: BenchmarkPoint | undefined,
	now: BenchmarkPoint | undefined,
): TaskFigureChange[] {
	const listed = TASK_FIGURES.map((f) => ratedMove(f, was, now)).filter(
		(m) => m.ratio > LISTED_TASK_FIGURE_RATIO,
	);
	if (!listed.length) return [];
	const { family, name, effortLabel } = point;
	const figures = listed.map((m) => m.move);
	const onBothSides = listed.filter(
		(m) => m.move.before !== null && m.move.after !== null,
	);
	const ratio = Math.max(0, ...onBothSides.map((m) => m.ratio));
	return [{ benchmark, family, name, effortLabel, figures, ratio }];
}

function boardFigureChanges(
	benchmark: BenchmarkId,
	before: ChartData,
	after: ChartData,
	dropped: ReadonlySet<FamilyId>,
): TaskFigureChange[] {
	const old = byPoint(before.leaderboards[benchmark].models);
	const fresh = byPoint(after.leaderboards[benchmark].models);
	return [...new Map([...old, ...fresh])].flatMap(([key, point]) =>
		dropped.has(point.family)
			? []
			: pointFigureChange(benchmark, point, old.get(key), fresh.get(key)),
	);
}

/** Largest moves first, appearances and removals last. Dropped families are
 * skipped: the catalog section names them. */
export function taskFigureChanges(
	before: ChartData,
	after: ChartData,
	dropped: ReadonlySet<FamilyId>,
): TaskFigureChange[] {
	const changes = BENCHMARK_IDS.flatMap((benchmark) =>
		boardFigureChanges(benchmark, before, after, dropped),
	);
	return [...changes].sort((a, b) => b.ratio - a.ratio);
}

function sameEntry(a: FrontierEntry | null, b: FrontierEntry | null) {
	return a?.tier === b?.tier && a?.color === b?.color;
}

export function frontierChanges(
	before: Frontier,
	after: Frontier,
	names: ReadonlyMap<string, string>,
): FrontierChange[] {
	const families = new Set([...Object.keys(before), ...Object.keys(after)]);
	return [...families].flatMap((family) => {
		const was = before[family] ?? null;
		const now = after[family] ?? null;
		if (sameEntry(was, now)) return [];
		const name = names.get(family) ?? family;
		return [{ family, name, before: was, after: now }];
	});
}

function identityMoves(was: BenchmarkPoint, now: BenchmarkPoint) {
	return IDENTITY_FIELDS.flatMap((field) =>
		was[field] === now[field]
			? []
			: [{ field, before: String(was[field]), after: String(now[field]) }],
	);
}

function pointIdentityChange(
	was: BenchmarkPoint | undefined,
	now: BenchmarkPoint,
): IdentityChange[] {
	const moves = was ? identityMoves(was, now) : [];
	if (!moves.length) return [];
	const { family, name, effortLabel } = now;
	return [{ family, name, efforts: [effortLabel], moves }];
}

/** One change per family and set of moves, listing the efforts that share it. */
function groupByMoves(changes: readonly IdentityChange[]): IdentityChange[] {
	const groups = new Map<string, IdentityChange>();
	for (const change of changes) {
		const key = `${change.family} ${JSON.stringify(change.moves)}`;
		const group = groups.get(key);
		if (group) group.efforts.push(...change.efforts);
		else groups.set(key, change);
	}
	return [...groups.values()];
}

type IdentityPoints = { benchmarks: BenchmarkDataset; chart: ChartData };

/** The catalog, then each shipped board. */
function pointLists({ benchmarks, chart }: IdentityPoints) {
	const boards = BENCHMARK_IDS.map((id) => chart.leaderboards[id].models);
	return [benchmarks.models, ...boards];
}

/** Points on both sides only: an added or dropped point is a catalog or score
 * change. A point changed alike in several lists is listed once. */
export function identityChanges(
	before: IdentityPoints,
	after: IdentityPoints,
): IdentityChange[] {
	const old = pointLists(before).map((points) => byPoint(points));
	const changes = pointLists(after).flatMap((points, list) =>
		points.flatMap((now) =>
			pointIdentityChange(old[list].get(placeKey(now.family, now.effort)), now),
		),
	);
	const unique = new Map(
		changes.map((c) => [JSON.stringify([c.family, c.efforts, c.moves]), c]),
	);
	return groupByMoves([...unique.values()]);
}

/** Every field a plan has; a field missing here fails the type check. */
const PLAN_FIELDS = Record.keys({
	id: true,
	vendor: true,
	lab: true,
	label: true,
	monthlyPriceUsd: true,
	harnesses: true,
	families: true,
	limits: true,
	allowanceKind: true,
	includedApiCreditUsd: true,
	thirdPartyHarnessAllowed: true,
	confidence: true,
	sourceUrl: true,
	reportedCap: true,
	publishedAllowance: true,
	weeklyShareByFamily: true,
	minEffortByFamily: true,
	maxEffortByFamily: true,
	promotionByFamily: true,
} as const satisfies Record<keyof Plan, true>);

function changedFields(was: Plan, now: Plan): string[] {
	return PLAN_FIELDS.filter((field) => !Equal.equals(was[field], now[field]));
}

function planFieldChange(was: Plan | undefined, now: Plan): PlanFieldChange[] {
	const plan = { planId: now.id, label: now.label };
	if (!was) return [{ ...plan, kind: "added" }];
	const fields = changedFields(was, now);
	return fields.length ? [{ ...plan, kind: "changed", fields }] : [];
}

export function planFieldChanges(
	before: readonly Plan[],
	after: readonly Plan[],
): PlanFieldChange[] {
	const old = new Map(before.map((p) => [p.id, p]));
	const fresh = new Set(after.map((p) => p.id));
	const removed = before
		.filter((p) => !fresh.has(p.id))
		.map((p): PlanFieldChange => ({
			planId: p.id,
			label: p.label,
			kind: "removed",
		}));
	return [
		...after.flatMap((now) => planFieldChange(old.get(now.id), now)),
		...removed,
	];
}
