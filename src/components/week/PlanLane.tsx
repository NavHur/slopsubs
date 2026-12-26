import { usagePromotionsOn } from "#/domain/value";
import { markedPrice, type PlanVerdict, weekEnd } from "#/lib/verdictCopy";
import { PlanDetails, PlanPromotions } from "./PlanDetails";
import { PlanName } from "./PlanName";

/** The ems of type a lane's week is wide. */
const LANE_SPAN = 10;

type LaneProps = { verdict: PlanVerdict };

/**
 * One plan's week: its price where the week starts, how it ends where its cap
 * does, and its name in ink as far as that. Opens on what the cap rests on.
 */
export function PlanLane({ verdict, any }: LaneProps & { any: boolean }) {
	return (
		<li>
			<details className="lane pb-2.5 open:pb-4 sm:pb-3 sm:open:pb-5">
				<LaneSummary verdict={verdict} />
				<PlanDetails verdict={verdict} any={any} className="pt-3" />
				<PlanPromotions verdict={verdict} className="pt-1.5" />
			</details>
		</li>
	);
}

function LaneSummary({ verdict }: LaneProps) {
	const { plan, basis, weeks } = verdict;
	return (
		<summary className="block cursor-pointer pt-2.5 sm:pt-3">
			<span className="sr-only">{plan.label}, </span>
			<LaneEnds verdict={verdict} />
			<PlanName
				name={plan.label}
				weeks={weeks}
				estimated={basis === "estimated"}
				span={LANE_SPAN}
				className="mt-0.5"
			/>
		</summary>
	);
}

/** What the week costs at its start, and how it goes where the ink stops. */
function LaneEnds({ verdict }: LaneProps) {
	const { plan, families, weeks } = verdict;
	const promotions = usagePromotionsOn(plan, families);
	return (
		<span className="lane-ends flex text-15md leading-snug font-bold sm:text-16md">
			<span
				className="flex items-baseline gap-x-2 pr-3 whitespace-nowrap sm:gap-x-3"
				style={{ flexBasis: `${Math.min(1, weeks) * 100}%` }}
			>
				<LanePrice verdict={verdict} />
				{promotions.map(({ summary, usageFactor }) => (
					<PromoMark key={summary} times={usageFactor} />
				))}
			</span>
			<span className="shrink-0 self-end">{weekEnd(verdict)}</span>
		</span>
	);
}

function PromoMark({ times }: { times: number | undefined }) {
	return (
		<span data-promo>
			{times}× promo<span className="sr-only">, </span>
		</span>
	);
}

function LanePrice({ verdict: { plan } }: LaneProps) {
	return (
		<b className="flex items-baseline gap-1.5 text-16md sm:text-18md">
			<span aria-hidden="true" className="lane-mark" />
			{markedPrice(plan)}
			<span className="sr-only"> a month, </span>
		</b>
	);
}
