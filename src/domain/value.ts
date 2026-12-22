import { EFFORTS, OUR_GAUGE_READINGS } from "./enums";
import type {
	BenchmarkPoint,
	Effort,
	FamilyId,
	LimitSample,
	Plan,
	Promotion,
	PublishedAllowance,
	ReportedCap,
} from "./model";
import { offerIdentity } from "./offer-identity";

export const WEEKS_PER_MONTH = 52 / 12;
const FULL_GAUGE_PERCENT = 100;

export type PlanCapacity =
	| { kind: "unmeasured" }
	| { kind: "reported"; report: ReportedCap }
	| { kind: "published"; allowance: PublishedAllowance }
	| {
			kind: "measured";
			/** API-equivalent spend that fills the weekly cap once. */
			weeklyCapApiUsd: number;
			sampleCount: number;
			gaugePercentObserved: number;
	  };

/**
 * Extrapolates the weekly cap from every sample recorded for the plan. Without
 * samples, falls back to the vendor's published allowance, then to a reported
 * figure, published by someone else or read off our own gauge by hand.
 */
function planCapacity(
	plan: Plan,
	samples: readonly LimitSample[],
): PlanCapacity {
	const own = samples.filter((s) => s.plan === plan.id);
	if (own.length === 0) return unsampledCapacity(plan);
	const apiUsd = own.reduce((sum, s) => sum + s.apiUsd, 0);
	const gauge = own.reduce(
		(sum, s) => sum + (s.endUsedPercent - s.startUsedPercent),
		0,
	);
	return {
		kind: "measured",
		weeklyCapApiUsd: (apiUsd / gauge) * FULL_GAUGE_PERCENT,
		sampleCount: own.length,
		gaugePercentObserved: gauge,
	};
}

function unsampledCapacity(plan: Plan): PlanCapacity {
	if (plan.publishedAllowance) {
		return { kind: "published", allowance: plan.publishedAllowance };
	}
	const report = plan.reportedCap;
	return report ? { kind: "reported", report } : { kind: "unmeasured" };
}

/** How a plan's weekly cap is known. */
type CapSource =
	| { basis: "measured" }
	/** `source` is the vendor's own description of the allowance. */
	| { basis: "published"; source: string }
	/** `source` is how the reported figure was reached, and `by` who reached it. */
	| { basis: "estimated"; source: string; by: string };

/** Said of a cap without usage samples: whether we have read it ourselves.
 * `by` is the reporter, or undefined for the vendor's own figure. */
export function unsampledNote(by?: string): string {
	return by === OUR_GAUGE_READINGS
		? "Read off our gauge by hand, not yet from usage samples."
		: "Not measured by us yet.";
}

/** API-priced usage one family may spend in a sustained week on a plan. */
export type WeeklyAllowance = CapSource & {
	/** What this family may spend: `share` of `capApiUsd`. */
	apiUsd: number;
	/** The family's whole weekly allowance, which sets its rate per API dollar. */
	capApiUsd: number;
	/** Below 1 when the family only gets part of the cap. */
	share: number;
	/** Set when the family's cap is smaller than the plan's fullest one. */
	fillsFaster: FasterFill | null;
};

/**
 * A family that fills the weekly gauge faster per API dollar than `than`, the
 * plan's model with the largest cap: `times` is that cap over the family's.
 */
export type FasterFill = { times: number; than: FamilyId };

/** The plan's distinct promotions on `families`: one offer on several models
 * counts once. */
export function promotionsOn(
	plan: Pick<Plan, "promotionByFamily">,
	families: readonly FamilyId[],
): Promotion[] {
	const running = families.flatMap((f) => plan.promotionByFamily[f] ?? []);
	return [...new Map(running.map((p) => [offerIdentity(p), p])).values()];
}

export function usagePromotionsOn(
	plan: Pick<Plan, "promotionByFamily">,
	families: readonly FamilyId[],
) {
	return promotionsOn(plan, families).filter(
		(p): p is Required<Promotion> => p.usageFactor !== undefined,
	);
}

/** Whether a promotion raises the plan's regular caps, so that leaving it out
 * changes the plan's value. */
export function hasUsagePromotion(
	plan: Pick<Plan, "promotionByFamily">,
): boolean {
	return Object.values(plan.promotionByFamily).some(
		(promotion) => promotion.usageFactor !== undefined,
	);
}

/** The plan without the promotions that raise its regular caps. One its cap
 * figures already count stays, since those figures still include it. */
export function atRegularUsage(plan: Plan): Plan {
	if (!hasUsagePromotion(plan)) return plan;
	return {
		...plan,
		promotionByFamily: Object.fromEntries(
			Object.entries(plan.promotionByFamily).filter(
				([, promotion]) => promotion.usageFactor === undefined,
			),
		),
	};
}

/** What a promotion multiplies the family's regular cap by; 1 without one. */
// ceiling: samples measured while the promotion runs already include it and
// would count it twice; tag samples with the promotion if one is ever measured.
function usageFactor(plan: Plan, family: FamilyId): number {
	return plan.promotionByFamily[family]?.usageFactor ?? 1;
}

/**
 * The family's weekly allowance on the plan, or null when the plan's capacity
 * is unknown or doesn't cover the family. A monthly allowance becomes its
 * weekly average: a week may burst higher, but not every week.
 */
function weeklyAllowance(
	plan: Plan,
	capacity: PlanCapacity,
	family: FamilyId,
): WeeklyAllowance | null {
	const share = plan.weeklyShareByFamily[family] ?? 1;
	const whole = wholeWeeklyAllowance(capacity, family);
	if (whole === null) return null;
	const capApiUsd = whole.apiUsd * usageFactor(plan, family);
	return {
		...whole,
		apiUsd: capApiUsd * share,
		capApiUsd,
		share,
		fillsFaster:
			capacity.kind === "reported"
				? fasterFill(plan, capacity.report, capApiUsd)
				: null,
	};
}

/** How much faster a cap of `capApiUsd` fills than the plan's largest,
 * promotions counted; ties for the largest go to the first listed family. */
function fasterFill(
	plan: Plan,
	report: ReportedCap,
	capApiUsd: number,
): FasterFill | null {
	const reported = Object.entries(report.weeklyCapApiUsdByFamily) as [
		FamilyId,
		number,
	][];
	const caps = reported.map(
		([family, cap]) => [family, cap * usageFactor(plan, family)] as const,
	);
	const [than, fullest] = caps.reduce((best, entry) =>
		entry[1] > best[1] ? entry : best,
	);
	if (fullest <= capApiUsd) return null;
	return { times: fullest / capApiUsd, than };
}

function wholeWeeklyAllowance(
	capacity: PlanCapacity,
	family: FamilyId,
): (CapSource & { apiUsd: number }) | null {
	switch (capacity.kind) {
		case "unmeasured":
			return null;
		case "published": {
			const monthly = capacity.allowance.apiUsdPerMonthByFamily[family];
			return monthly === undefined
				? null
				: {
						apiUsd: monthly / WEEKS_PER_MONTH,
						basis: "published",
						source: capacity.allowance.basis,
					};
		}
		case "reported": {
			const weekly = capacity.report.weeklyCapApiUsdByFamily[family];
			return weekly === undefined
				? null
				: {
						apiUsd: weekly,
						basis: "estimated",
						source: [
							capacity.report.basis,
							capacity.report.boostByFamily?.[family]?.note,
						]
							.filter(Boolean)
							.join(". "),
						by: capacity.report.by,
					};
		}
		case "measured":
			return { apiUsd: capacity.weeklyCapApiUsd, basis: "measured" };
	}
}

/**
 * API-equivalent dollars per dollar of subscription at the family's full-gauge
 * rate (its whole weekly cap every week of the month, plus bundled API credit),
 * for comparing cost per task. Below 1, paying per token is cheaper. A family
 * held to part of the cap keeps the multiple its own cap gives; the share
 * limits only how much of it a week can use, so its tasks a week shrink.
 */
function valueMultiple(plan: Plan, allowance: WeeklyAllowance): number {
	return (
		(allowance.capApiUsd * WEEKS_PER_MONTH + plan.includedApiCreditUsd) /
		plan.monthlyPriceUsd
	);
}

/** What one model family gets from a plan, and what that is worth. */
export type FamilyValue = {
	allowance: WeeklyAllowance;
	/** API-equivalent dollars per subscription dollar; see `valueMultiple`. */
	valueMultiple: number;
};

/** A plan's weekly cap and what it is worth to each family it lists. */
export type PlanValue = {
	plan: Plan;
	capacity: PlanCapacity;
	/**
	 * The listed families whose cap is known, in the plan's order. A family
	 * missing here draws no Plan line and can't be sized for a week.
	 */
	families: ReadonlyMap<FamilyId, FamilyValue>;
	/**
	 * Whether the plan lists the family and the effort falls within any
	 * minimum and maximum the plan sets for that family.
	 */
	serves: (family: FamilyId, effort: Effort) => boolean;
};

/**
 * Values the plan once from its samples: capacity, then each family's weekly
 * allowance and value multiple, with bundled API credit counted in.
 */
export function planValue(
	plan: Plan,
	samples: readonly LimitSample[],
): PlanValue {
	const capacity = planCapacity(plan, samples);
	const families = new Map(
		plan.families.flatMap((family) => {
			const allowance = weeklyAllowance(plan, capacity, family);
			if (allowance === null) return [];
			const value = {
				allowance,
				valueMultiple: valueMultiple(plan, allowance),
			};
			return [[family, value] as const];
		}),
	);
	return {
		plan,
		capacity,
		families,
		serves: (family, effort) => servesEffort(plan, family, effort),
	};
}

function servesEffort(plan: Plan, family: FamilyId, effort: Effort): boolean {
	if (!plan.families.includes(family)) return false;
	const min = plan.minEffortByFamily?.[family];
	if (min !== undefined && EFFORTS.indexOf(effort) < EFFORTS.indexOf(min))
		return false;
	const max = plan.maxEffortByFamily[family];
	return max === undefined || EFFORTS.indexOf(effort) <= EFFORTS.indexOf(max);
}

export type Pricing =
	| { kind: "api" }
	| {
			kind: "plan";
			plan: Plan;
			allowance: WeeklyAllowance;
			valueMultiple: number;
	  };

/** A benchmark with both measures, so it can be plotted. */
export type PlottableBenchmark = BenchmarkPoint & {
	score: number;
	/** At API prices. */
	costPerTaskUsd: number;
};

export type ValuePoint = {
	/** The key of the line the point is on. */
	lineKey: string;
	benchmark: PlottableBenchmark;
	score: number;
	costPerTaskUsd: number;
	pricing: Pricing;
};

/** A plan line or an API line: one model family under one pricing. */
export type ValueLine = {
	/** Stable across renders: `family@plan-id`, or `family@api`. */
	key: string;
	family: FamilyId;
	pricing: Pricing;
	/** Lowest effort first. A line with no point is not drawn, so never
	 * empty. */
	points: readonly [ValuePoint, ...ValuePoint[]];
};

function isPlottable(point: BenchmarkPoint): point is PlottableBenchmark {
	return point.score !== null && point.costPerTaskUsd !== null;
}

/** The family's line under `pricing`, or none when no point is shown. */
function lineFor(
	points: readonly PlottableBenchmark[],
	family: FamilyId,
	pricing: Pricing,
): ValueLine[] {
	const divisor = pricing.kind === "plan" ? pricing.valueMultiple : 1;
	const key =
		pricing.kind === "plan" ? `${family}@${pricing.plan.id}` : `${family}@api`;
	const [first, ...rest] = points
		.filter((p) => p.family === family)
		.sort((a, b) => a.effortOrder - b.effortOrder)
		.map((benchmark): ValuePoint => ({
			lineKey: key,
			benchmark,
			score: benchmark.score,
			costPerTaskUsd: benchmark.costPerTaskUsd / divisor,
			pricing,
		}));
	return first ? [{ key, family, pricing, points: [first, ...rest] }] : [];
}

type PointsOf<Point> = { points: readonly [Point, ...Point[]] };

/** Every point on the value lines, line by line: the one place value lines flatten. */
export function linePoints<Point>(
	lines: readonly [PointsOf<Point>, ...PointsOf<Point>[]],
): [Point, ...Point[]];
export function linePoints<Point>(lines: readonly PointsOf<Point>[]): Point[];
export function linePoints<Point>(lines: readonly PointsOf<Point>[]): Point[] {
	return lines.flatMap((line) => line.points);
}

/**
 * Every plotted line, API lines first, then each checked plan's in the order
 * the plans come: a plan line for each selected family under each plan with a
 * known cap that covers it, at that plan's effective cost, and, when `showApi`
 * is on, an API line for each family that some plan line was drawn for. With
 * no plan line there is no API line to compare it with. Hidden reasoning
 * efforts are left out; a plan's effort cap clips only its own line.
 */
export function valueLines({
	benchmarks,
	families,
	plans,
	samples,
	showApi,
	hiddenEfforts,
}: {
	benchmarks: readonly BenchmarkPoint[];
	families: readonly FamilyId[];
	plans: readonly Plan[];
	samples: readonly LimitSample[];
	showApi: boolean;
	hiddenEfforts: readonly Effort[];
}): ValueLine[] {
	const hidden = new Set(hiddenEfforts);
	const shownFamilies = new Set(families);
	const plottable = benchmarks
		.filter(isPlottable)
		.filter((p) => !hidden.has(p.effort));
	const subscribed = plans.flatMap((plan) => {
		const value = planValue(plan, samples);
		return [...value.families]
			.filter(([family]) => shownFamilies.has(family))
			.flatMap(([family, { allowance, valueMultiple }]) => {
				const served = plottable.filter((p) => value.serves(family, p.effort));
				return lineFor(served, family, {
					kind: "plan",
					plan,
					allowance,
					valueMultiple,
				});
			});
	});
	const covered = new Set(subscribed.map((line) => line.family));
	const api = showApi
		? families
				.filter((f) => covered.has(f))
				.flatMap((f) => lineFor(plottable, f, { kind: "api" }))
		: [];
	return [...api, ...subscribed];
}
