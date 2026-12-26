// The changes a refresh summary lists beside scores, prices and plan values:
// task figures, the frontier, model identities and plan fields.

import { Record } from "effect";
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
	/** The largest move's factor; Infinity when a figure appeared or went away. */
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
	"deprecated",
] as const satisfies readonly (keyof BenchmarkPoint)[];

export type IdentityMove = {
	field: (typeof IDENTITY_FIELDS)[number];
	before: string;
	after: string;
};

/** Catalog points of one family whose name, lab, effort label or deprecation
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

function byPoint(points: readonly BenchmarkPoint[]) {
	return new Map(points.map((p) => [`${p.family}@${p.effort}`, p]));
}

/** The factor between two figures; Infinity when exactly one is missing or zero. */
function figureRatio(was: number | null, now: number | null): number {
	if (was === now) return 1;
	if (was === null || now === null || was === 0 || now === 0) return Infinity;
	return Math.max(was, now) / Math.min(was, now);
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

/** A point on one side only is listed when unscored there, since a scored one
 * already has a score line. */
function pointFigureChange(
	benchmark: BenchmarkId,
	point: BenchmarkPoint,
	was: BenchmarkPoint | undefined,
	now: BenchmarkPoint | undefined,
): TaskFigureChange[] {
	if (!(was && now) && point.score !== null) return [];
	const listed = TASK_FIGURES.map((f) => ratedMove(f, was, now)).filter(
		(m) => m.ratio > LISTED_TASK_FIGURE_RATIO,
	);
	if (!listed.length) return [];
	const { family, name, effortLabel } = point;
	const figures = listed.map((m) => m.move);
	const ratio = Math.max(...listed.map((m) => m.ratio));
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

/** Largest moves first. Dropped families are skipped: the catalog section
 * names them. */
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

/** Points on both sides only: an added or dropped point is a catalog or score change. */
export function identityChanges(
	before: BenchmarkDataset,
	after: BenchmarkDataset,
): IdentityChange[] {
	const old = byPoint(before.models);
	return groupByMoves(
		after.models.flatMap((now) =>
			pointIdentityChange(old.get(`${now.family}@${now.effort}`), now),
		),
	);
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
	return PLAN_FIELDS.filter(
		(field) => JSON.stringify(was[field]) !== JSON.stringify(now[field]),
	);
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
