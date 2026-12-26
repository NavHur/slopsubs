import type { FamilyId, Plan } from "./model";
import { sumOf } from "./sum";
import { WEEKS_PER_MONTH, type WeeklyAllowance } from "./value";

/** One family's weekly API-priced need and its allowance on a plan. */
export type FamilyNeed = {
	family: FamilyId;
	apiUsdPerWeek: number;
	allowance: WeeklyAllowance;
};

/** How a sized plan meets a workload. */
export type PlanFitOutcome =
	| {
			kind: "fits";
			/** Share of the weekly cap the week uses, 0 to 1, at its tightest. */
			capUse: number;
			/** Bundled API credit the overflow spends each month. */
			creditUsdPerMonth: number;
	  }
	| {
			kind: "short";
			/** The family whose limit runs out first. */
			binding: FamilyId;
			/** Share of the week's API-priced need the plan covers, 0 to 1. */
			coverage: number;
			/** API-priced need left over once the cap and credit are spent. */
			shortUsdPerMonth: number;
	  };

/**
 * Whether the plan's weekly cap, then its bundled credit, covers the week.
 *
 * Families on one plan share its weekly gauge: a dollar of a family fills
 * 1 ÷ its whole cap of it, so a family with a smaller cap (Fable on Claude
 * Max) fills it faster, and the week fits while the families' gauge use sums
 * to at most 1. A family held to a share of the cap must also stay within its
 * allowance. What goes past either limit spills into the monthly API credit.
 */
export function planFit(
	plan: Plan,
	needs: readonly FamilyNeed[],
): PlanFitOutcome {
	const capUse = tightestUse(needs);
	if (capUse <= 1) return { kind: "fits", capUse, creditUsdPerMonth: 0 };
	const overflowUsdPerMonth = weeklyOverflow(needs) * WEEKS_PER_MONTH;
	if (overflowUsdPerMonth <= plan.includedApiCreditUsd) {
		return { kind: "fits", capUse: 1, creditUsdPerMonth: overflowUsdPerMonth };
	}
	const shortUsdPerMonth = overflowUsdPerMonth - plan.includedApiCreditUsd;
	const needUsdPerMonth =
		sumOf(needs, (n) => n.apiUsdPerWeek) * WEEKS_PER_MONTH;
	return {
		kind: "short",
		binding: bindingFamily(needs),
		coverage: 1 - shortUsdPerMonth / needUsdPerMonth,
		shortUsdPerMonth,
	};
}

/**
 * How many weeks like this one the plan covers: the most its needs can be
 * multiplied by and still fit the weekly cap, then the bundled credit. Worked
 * evenly, a week too big for the plan stops after this part of it.
 */
export function weeksCovered(plan: Plan, needs: readonly FamilyNeed[]): number {
	const onCap = 1 / tightestUse(needs);
	const creditUsdPerWeek = plan.includedApiCreditUsd / WEEKS_PER_MONTH;
	return creditUsdPerWeek > 0 && Number.isFinite(onCap)
		? weeksWithCredit(needs, { onCap, creditUsdPerWeek })
		: onCap;
}

const BISECTIONS = 60;

/** The weeks at which what the cap can't hold just uses up the credit. */
function weeksWithCredit(
	needs: readonly FamilyNeed[],
	{ onCap, creditUsdPerWeek }: { onCap: number; creditUsdPerWeek: number },
): number {
	const widestCap = Math.max(...needs.map((n) => n.allowance.capApiUsd));
	const needUsdPerWeek = sumOf(needs, (n) => n.apiUsdPerWeek);
	let covered = onCap;
	// The cap never pays for more than its widest family's worth of the week.
	let past = (widestCap + creditUsdPerWeek) / needUsdPerWeek;
	for (let step = 0; step < BISECTIONS; step++) {
		const weeks = (covered + past) / 2;
		if (weeklyOverflow(timesOver(needs, weeks)) <= creditUsdPerWeek)
			covered = weeks;
		else past = weeks;
	}
	return past;
}

function timesOver(needs: readonly FamilyNeed[], weeks: number): FamilyNeed[] {
	return needs.map((need) => ({
		...need,
		apiUsdPerWeek: need.apiUsdPerWeek * weeks,
	}));
}

/** The share of the weekly cap the week uses, at its tightest limit. */
function tightestUse(needs: readonly FamilyNeed[]): number {
	return Math.max(gaugeUse(needs), ...needs.map(shareUse));
}

function gaugeUse(needs: readonly FamilyNeed[]): number {
	return sumOf(needs, familyGauge);
}

/** The part of the shared gauge the family's week fills. */
function familyGauge(need: FamilyNeed): number {
	return need.apiUsdPerWeek / need.allowance.capApiUsd;
}

/** The family's use of its own allowance: its share of the cap. */
function shareUse(need: FamilyNeed): number {
	return need.apiUsdPerWeek / need.allowance.apiUsd;
}

/**
 * The fewest API-priced dollars a week that must leave the cap for the rest
 * to fit: first what each family needs past its share, then, while the gauge
 * still overflows, the dollars that fill it fastest (smallest cap first).
 */
function weeklyOverflow(needs: readonly FamilyNeed[]): number {
	const kept = needs.map((n) => ({
		cap: n.allowance.capApiUsd,
		usd: Math.min(n.apiUsdPerWeek, n.allowance.apiUsd),
	}));
	let overflow = sumOf(
		needs,
		(n) => n.apiUsdPerWeek - Math.min(n.apiUsdPerWeek, n.allowance.apiUsd),
	);
	let excessGauge = sumOf(kept, (k) => k.usd / k.cap) - 1;
	kept.sort((a, b) => a.cap - b.cap);
	for (const { cap, usd } of kept) {
		if (excessGauge <= 0) break;
		const take = Math.min(usd, excessGauge * cap);
		overflow += take;
		excessGauge -= take / cap;
	}
	return overflow;
}

/** The family past its share by the most, else the one filling the most gauge. */
function bindingFamily(needs: readonly FamilyNeed[]): FamilyId {
	const pastShare = needs.filter((n) => shareUse(n) > 1);
	const candidates = pastShare.length > 0 ? pastShare : needs;
	const measure = pastShare.length > 0 ? shareUse : familyGauge;
	let [binding] = candidates;
	for (const need of candidates)
		if (measure(need) > measure(binding)) binding = need;
	return binding.family;
}
