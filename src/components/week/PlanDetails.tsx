import type { ReactNode } from "react";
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
	pickedModel,
	children,
}: {
	verdict: PlanVerdict;
	/** Whether the plan ran the week on one of several models. */
	pickedModel: boolean;
	/** What else is known of it, before its sources. */
	children?: ReactNode;
}) {
	const notes = verdictNotes(verdict, pickedModel);
	return (
		<>
			<CapLine verdict={verdict} />
			{notes.length > 0 && <p>{notes.join(" ")}</p>}
			{children}
			<BoostNotes verdict={verdict} />
			<SourceRow>
				<PlanSources plan={verdict.plan} basis={verdict.basis} />
			</SourceRow>
		</>
	);
}

/** How the cap is known, marked as the charts mark it: half filled when it is
 * an estimate. */
function CapLine({ verdict: { plan, basis } }: { verdict: PlanVerdict }) {
	return (
		<p>
			<span className="mr-1.5 inline-block align-[-0.08em]">
				<FootingMark footing={capFooting[basis]} />
			</span>
			<b>{CAP_LABEL[basis]}.</b> {capOrigin(plan, basis)}
		</p>
	);
}

/** A caveat for each promotion behind the plan's figures: they end with it. */
export function PlanPromotions({
	verdict: { plan, families },
}: {
	verdict: PlanVerdict;
}) {
	return promotionsOn(plan, families).map((promotion) => (
		<p key={offerIdentity(promotion)}>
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
