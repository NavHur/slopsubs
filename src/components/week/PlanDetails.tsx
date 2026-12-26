import { cn } from "cn";
import type { ReactNode } from "react";
import { FootingMark } from "#/components/chart/FootingDot";
import type { Plan } from "#/domain/model";
import { offerIdentity } from "#/domain/offer-identity";
import { promotionsOn } from "#/domain/value";
import { capFooting } from "#/lib/footing";
import { formatDay } from "#/lib/format";
import {
	CAP_LABEL,
	capOrigin,
	type PlanVerdict,
	verdictNotes,
} from "#/lib/verdictCopy";

/** What a plan's figures rest on: its cap, boosts and sources. */
export function PlanDetails({
	verdict,
	any,
	className,
}: {
	verdict: PlanVerdict;
	/** Whether the plan's model was picked for it, by "Any flagship". */
	any: boolean;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex max-w-[68ch] flex-col gap-1.5 text-15md leading-snug",
				className,
			)}
		>
			<CapLine verdict={verdict} />
			<p>{verdictNotes(verdict, any).join(" ")}</p>
			<BoostNotes verdict={verdict} />
			<SourceLinks verdict={verdict} />
		</div>
	);
}

/** How the cap is known, marked as the charts mark it: half filled when it is
 * an estimate. */
function CapLine({ verdict: { plan, basis } }: { verdict: PlanVerdict }) {
	return (
		<p>
			<span className="mr-1.5 inline-block align-[-0.05em]">
				<FootingMark footing={capFooting[basis]} />
			</span>
			<b>{CAP_LABEL[basis]}.</b> {capOrigin(plan, basis)}
		</p>
	);
}

/** A link to where one of a plan's figures comes from, named for the plan to
 * a screen reader, which may list links on their own. */
function PlanSource({
	plan,
	href,
	children,
}: {
	plan: Plan;
	href: string;
	children: ReactNode;
}) {
	return (
		<a href={href} target="_blank" rel="noreferrer" className="action">
			<span className="sr-only">{plan.label}: </span>
			{children}
		</a>
	);
}

/** A caveat for each promotion behind the plan's figures: they end with it. */
export function PlanPromotions({
	verdict: { plan, families },
	className,
}: {
	verdict: PlanVerdict;
	className?: string;
}) {
	return promotionsOn(plan, families).map((promotion) => (
		<p
			key={offerIdentity(promotion)}
			className={cn("max-w-[68ch] text-15md leading-snug", className)}
		>
			<b>Promo until {formatDay(promotion.endsOn)}.</b> {promotion.summary}.{" "}
			<PlanSource plan={plan} href={promotion.url}>
				Promo source
			</PlanSource>
		</p>
	));
}

/** The reported boosts an estimated or measured cap counts, for the models
 * this week uses. */
function BoostNotes({
	verdict: { plan, basis, families },
}: {
	verdict: PlanVerdict;
}) {
	return families.map((family) => {
		const boost =
			basis !== "published" && plan.reportedCap?.boostByFamily?.[family];
		return (
			boost && (
				<p key={family}>
					{boost.note}.{" "}
					<PlanSource plan={plan} href={boost.url}>
						Boost source
					</PlanSource>
				</p>
			)
		);
	});
}

/** Where the cap was read: a report's own page, a published allowance's, or
 * failing both the plan's. */
function capSourceUrl({ plan, basis }: PlanVerdict): string {
	const cap =
		basis === "published" ? plan.publishedAllowance : plan.reportedCap;
	return cap?.url ?? plan.sourceUrl;
}

function SourceLinks({ verdict }: { verdict: PlanVerdict }) {
	const { plan } = verdict;
	const capUrl = capSourceUrl(verdict);
	const shared = capUrl === plan.sourceUrl;
	return (
		<p className="flex gap-5">
			<PlanSource plan={plan} href={plan.sourceUrl}>
				{shared ? "Pricing and cap source" : "Pricing source"}
			</PlanSource>
			{!shared && (
				<PlanSource plan={plan} href={capUrl}>
					Cap source
				</PlanSource>
			)}
		</p>
	);
}
