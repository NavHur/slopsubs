import { leaderboards } from "#/data";
import type { Plan, PlanId } from "#/domain/model";
import { type OwnPlanAdvice, ownPlanAdvice } from "#/lib/ownPlan";
import { formatWeek } from "#/lib/weekCopy";
import { ANSWER_ID } from "../page/anchors";
import type { Comparison } from "../page/useComparison";
import { Announced } from "../week/Announced";

/** The plan already paid for, and what to do about it. */
type Own = { plan: Plan; advice: OwnPlanAdvice };

/** Whether to keep the plan already paid for, or why an unpriced week can't
 * tell; null without a plan. */
function ownPlan({
	week: { inputs },
	values,
	result,
	benchmark,
}: Comparison): Own | null {
	const own = values.find(({ plan }) => plan.id === inputs.have);
	if (!own) return null;
	const advice =
		result.kind === "unpriced"
			? {
					call: null,
					reason: "Your week has no price, so we can't say whether it fits.",
				}
			: ownPlanAdvice({
					own,
					points: leaderboards[benchmark].models,
					inputs,
					result,
				});
	return { plan: own.plan, advice };
}

/** What the week comes to among the compared plans, and what that means for
 * the plan already paid for. */
export function Answer({ comparison }: { comparison: Comparison }) {
	const { said, choice } = comparison;
	const own = ownPlan(comparison);
	return (
		<div className="page-top answer wrap">
			<h1 id={ANSWER_ID} tabIndex={-1} className="page-title display">
				{said.title}
			</h1>
			<p className="page-note">
				{said.note}{" "}
				{said.better && <AddPlan plan={said.better} onAdd={choice.toggle} />}
			</p>
			{own && <OwnPlanLine own={own} />}
			<Announced text={spoken(comparison, own)} />
		</div>
	);
}

/** Puts a plan that does better beside the compared ones. */
function AddPlan({
	plan: { id, label },
	onAdd,
}: {
	plan: Plan;
	onAdd: (id: PlanId) => void;
}) {
	return (
		<button
			type="button"
			onClick={() => {
				document.getElementById(ANSWER_ID)?.focus({ preventScroll: true });
				onAdd(id);
			}}
			className="toggle"
		>
			Add {label}
		</button>
	);
}

function OwnPlanLine({
	own: {
		plan,
		advice: { call, reason },
	},
}: {
	own: Own;
}) {
	return (
		<p className="page-note">
			You pay for {plan.label}. {call && <b>{call}</b>} {reason}
		</p>
	);
}

/** The week and its answer in full, for whoever hears the page. */
function spoken(
	{ week, benchmarkName, said }: Comparison,
	own: Own | null,
): string {
	return [
		`${formatWeek(week.inputs, benchmarkName)}.`,
		said.title,
		said.note,
		own && `You pay for ${own.plan.label}.`,
		own?.advice.call,
		own?.advice.reason,
	]
		.filter(Boolean)
		.join(" ");
}
