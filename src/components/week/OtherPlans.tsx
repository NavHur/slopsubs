import type { ReactNode } from "react";
import { type PlanVerdict, starNote } from "#/lib/verdictCopy";
import { PlanLane } from "./PlanLane";
import { WeekDays } from "./WeekDays";

/** Every other plan that can be sized, cheapest first, as weeks to compare. */
export function OtherPlans({
	plans,
	any,
	children,
}: {
	plans: readonly PlanVerdict[];
	any: boolean;
	/** What the list can be changed or used with. */
	children: ReactNode;
}) {
	const some = plans.length > 0;
	return (
		<section
			aria-labelledby="other-plans"
			className="wrap pt-8 sm:pt-10 lg:pt-7"
		>
			<div className="grid lg:grid-cols-2 lg:gap-x-12">
				<h2
					id="other-plans"
					className="text-24md leading-tight font-black sm:text-28md"
				>
					{some
						? "The other plans, cheapest first"
						: "No other plan to compare"}
				</h2>
				{some && (
					<p className="mt-2 max-w-[68ch] text-16md leading-snug lg:col-start-2 lg:row-span-2 lg:row-start-1">
						The ink shows how far a plan&apos;s cap goes when you spread the
						week evenly from Monday. A slanted end is an estimated cap, a
						straight end a published or measured one. Open a plan to see what
						its cap rests on.
					</p>
				)}
				<div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-1">
					{children}
				</div>
			</div>
			{some && <LaneColumns plans={plans} any={any} />}
		</section>
	);
}

type LanesProps = { plans: readonly PlanVerdict[]; any: boolean };

function LaneColumns({ plans, any }: LanesProps) {
	const half = Math.ceil(plans.length / 2);
	const star = starNote(plans.map(({ plan }) => plan));
	return (
		<>
			<div className="mt-5 grid lg:grid-cols-2 lg:gap-x-12">
				<Lanes plans={plans.slice(0, half)} any={any} />
				{plans.length > half && (
					<Lanes plans={plans.slice(half)} any={any} from={half} />
				)}
			</div>
			{star && <p className="mt-3 text-15md">{star}</p>}
		</>
	);
}

/** Half of the list on wide screens; on narrow ones the halves run together. */
function Lanes({
	plans,
	any,
	from = 0,
}: LanesProps & {
	/** How many plans come before these. */
	from?: number;
}) {
	return (
		<div>
			<WeekDays
				initials
				className={from > 0 ? "border-b-2 max-lg:hidden" : "border-b-2"}
			/>
			<ol start={from + 1} className="week-days">
				{plans.map((verdict) => (
					<PlanLane key={verdict.plan.id} verdict={verdict} any={any} />
				))}
			</ol>
		</div>
	);
}
