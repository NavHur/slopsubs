import { cn } from "cn";
import { FootingMark } from "#/components/chart/FootingDot";
import { PlanSource, PlanSources, SourceRow } from "#/components/PlanSources";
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
			<SourceRow>
				<PlanSources plan={verdict.plan} basis={verdict.basis} />
			</SourceRow>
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
