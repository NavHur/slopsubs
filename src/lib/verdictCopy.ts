import type { Plan } from "#/domain/model";
import type { CapBasis, PlanFit, PlanShort } from "#/domain/recommend";
import { unsampledNote, usagePromotionsOn } from "#/domain/value";
import { familyName } from "./families";
import { formatCost, formatPrice, formatShortDay } from "./format";
import { requireValue } from "./requireValue";

const DAYS = [
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
	"Sunday",
] as const;

const LIST = new Intl.ListFormat("en-US", { type: "conjunction" });
const EITHER = new Intl.ListFormat("en-US", { type: "disjunction" });

/** A plan that holds the week, or the part of it a smaller one does. */
export type PlanVerdict = PlanFit | PlanShort;

/** A plan's price, starred when its sources aren't the vendor's own. Wherever
 * one may be, `starNote` says what the star means. */
export function markedPrice(plan: Plan): string {
	const star = plan.confidence === "primary" ? "" : "*";
	return `${formatPrice(plan.monthlyPriceUsd)}${star}`;
}

/** What the star on some of these plans' prices means; null without one. The
 * star stays on the line its words start on. */
export function starNote(plans: readonly Plan[]): string | null {
	const sources = new Set(plans.map((plan) => plan.confidence));
	sources.delete("primary");
	return sources.size > 0
		? `*\u00A0The price comes from ${EITHER.format(sources)} sources.`
		: null;
}

/** "about " before a figure worked out from an estimated cap. */
export function aboutIf(basis: CapBasis): string {
	return basis === "estimated" ? "about " : "";
}

/** Before "nothing" or "all", for a share that rounds to 0% or 100%. */
function nearly(basis: CapBasis): string {
	return basis === "estimated" ? "just about" : "almost";
}

/** The part of a plan's box left over by a week, of which it holds so many. */
export function roomLeft(weeks: number): number {
	return 1 - 1 / weeks;
}

/** What a plan has left when the week is done: "about 63% to spare". */
export function toSpare({ basis, weeks }: PlanFit): string {
	const percent = Math.round(roomLeft(weeks) * 100);
	if (percent === 0) return `${nearly(basis)} nothing to spare`;
	if (percent === 100) return `${nearly(basis)} all of it to spare`;
	return `${aboutIf(basis)}${percent}% to spare`;
}

/** The part of the week a plan too small for it holds: "about 56% of the
 * week". */
export function shareCovered({ basis, weeks }: PlanShort): string {
	const percent = Math.round(weeks * 100);
	if (percent === 0) return `${nearly(basis)} none of the week`;
	if (percent === 100) return `${nearly(basis)} all of the week`;
	return `${aboutIf(basis)}${percent}% of the week`;
}

/** The day a plan too small for the week stops, worked evenly from Monday. */
export function lastDay({ basis, weeks }: PlanShort): string {
	const day = Math.min(DAYS.length - 1, Math.floor(weeks * DAYS.length));
	return `${basis === "estimated" ? "around" : "on"} ${DAYS[day]}`;
}

/** How a plan's week ends: "about 63% to spare", "runs out on Friday". */
export function weekEnd(verdict: PlanVerdict): string {
	return verdict.kind === "fits"
		? toSpare(verdict)
		: `runs out ${lastDay(verdict)}`;
}

/** How a plan's cap is known, in words. */
export const CAP_LABEL = {
	estimated: "Estimated cap",
	published: "Published cap",
	measured: "Measured cap",
} satisfies Record<CapBasis, string>;

/** "Promo until Jan 3", for a plan whose size a promotion raises. */
export function promotedUntil({
	plan,
	families,
}: Pick<PlanVerdict, "plan" | "families">): string | null {
	const [promotion] = usagePromotionsOn(plan, families);
	return promotion ? `Promo until ${formatShortDay(promotion.endsOn)}` : null;
}

/** Where a plan's cap comes from, in whole sentences. */
export function capOrigin(
	{ id, reportedCap, publishedAllowance }: Plan,
	basis: CapBasis,
): string {
	switch (basis) {
		case "estimated": {
			const cap = requireValue(reportedCap, `the reported cap of ${id}`);
			return `${cap.basis}. ${unsampledNote(cap.by)}`;
		}
		case "published": {
			const cap = requireValue(publishedAllowance, `the allowance of ${id}`);
			return `${cap.basis}, averaged over the weeks of a month. ${unsampledNote()}`;
		}
		case "measured":
			return "Measured from our own usage samples.";
		default:
			return basis satisfies never;
	}
}

/** What a plan's figures rest on besides its cap, one sentence each.
 * `pickedModel`: whether the plan ran the week on one of several models. */
export function verdictNotes(
	verdict: PlanVerdict,
	pickedModel: boolean,
): string[] {
	const ran = LIST.format(verdict.families.map(familyName));
	return [
		...(pickedModel ? [`Worked out on ${ran}.`] : []),
		...(verdict.kind === "short" ? shortNotes(verdict) : []),
		...creditNotes(verdict),
	];
}

/** What a plan's box owes to the API credit that comes with the plan. */
function creditNotes(verdict: PlanVerdict): string[] {
	const { basis, plan } = verdict;
	if (plan.includedApiCreditUsd === 0) return [];
	const credit = `the ${formatCost(plan.includedApiCreditUsd)} a month of API credit that comes with it`;
	const used = verdict.kind === "fits" ? verdict.creditUsdPerMonth : 0;
	return [
		used > 0
			? `Uses ${aboutIf(basis)}${formatCost(used)} of ${credit}.`
			: `The box counts ${credit}.`,
	];
}

function shortNotes(verdict: PlanShort): string[] {
	const { families, binding } = verdict;
	const holds = `Holds ${shareCovered(verdict)}.`;
	return [
		...(families.length > 1 ? [`${familyName(binding)} runs out first.`] : []),
		`${holds} ${restOfWeek(verdict)}.`,
	];
}

/** What a plan that runs out leaves to pay for, without a full stop. */
function restOfWeek({ basis, restUsdPerMonth }: PlanShort): string {
	return `The rest would cost ${aboutIf(basis)}${formatCost(restUsdPerMonth)} a month at API prices`;
}
