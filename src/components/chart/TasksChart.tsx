import type { PlanTasks, TaskRow } from "#/domain/ranges";
import {
	usagePromotionsOn,
	unsampledNote,
	type WeeklyAllowance,
} from "#/domain/value";
import { familyName } from "#/lib/families";
import { capFooting } from "#/lib/footing";
import {
	formatCapShare,
	formatCount,
	formatDay,
	formatFasterFill,
	formatUsd,
} from "#/lib/format";
import { RangeChart } from "./RangeChart";
import {
	modelRow,
	type RangeGroup,
	type RangeRow,
	type RangeUnits,
} from "./rangeRows";

const TASK_UNITS: RangeUnits = {
	format: formatCount,
	axisLabel: "Tasks a week (log scale)",
	spoken: "tasks a week",
};

/** Where a cap comes from, shown under the plan's heading. */
function capSource(allowance: WeeklyAllowance): string {
	switch (allowance.basis) {
		case "estimated":
			return `${allowance.source}. ${unsampledNote(allowance.by)}`;
		case "published":
			return `${allowance.source}, averaged over the weeks of a month`;
		case "measured":
			return "Measured from our own usage samples";
		default:
			return allowance satisfies never;
	}
}

/**
 * The plan's whole weekly cap, or how its per-model allowance reads. A model
 * that fills the cap faster has a smaller one of its own, so the heading
 * gives the largest: the model it is compared with.
 */
function capText({ capApiUsd, basis, fillsFaster }: WeeklyAllowance): string {
	if (basis === "published") return "each model's monthly allowance, per week";
	const fullest = capApiUsd * (fillsFaster?.times ?? 1);
	return `${formatUsd(fullest)} a week at API prices`;
}

/** A sentence per model that fills the plan's cap faster than its fullest
 * model, such as "Fable 5.2 fills it 2.4× faster than Opus 5.5." */
function fasterFillNotes(rows: readonly TaskRow[]): string[] {
	return rows.flatMap(({ family, allowance: { fillsFaster } }) =>
		fillsFaster
			? [
					`${familyName(family)} fills it ${formatFasterFill(fillsFaster.times, familyName(fillsFaster.than))}.`,
				]
			: [],
	);
}

/** A sentence per promotion that raises the cap above what its source gives. */
function promotionNotes({ plan, rows }: PlanHeadingProps): string[] {
	const families = rows.map((row) => row.family);
	return usagePromotionsOn(plan, families).map(
		({ usageFactor, summary, endsOn }) =>
			`${usageFactor}× promo until ${formatDay(endsOn)}: ${summary}.`,
	);
}

type PlanHeadingProps = {
	plan: PlanTasks["plan"];
	rows: Readonly<PlanTasks["rows"]>;
};

function PlanHeading({ plan, rows }: PlanHeadingProps) {
	const { allowance } = rows[0];
	const notes = [
		capSource(allowance),
		...promotionNotes({ plan, rows }),
		...fasterFillNotes(rows),
	];
	return (
		<>
			<p className="flex flex-wrap items-baseline gap-x-2">
				<span className="font-medium">{plan.label}</span>
				<span className="text-muted">{capText(allowance)}</span>
				<span className="rounded-sm border border-line px-1 text-11md text-subtle">
					{`${allowance.basis} cap`}
				</span>
			</p>
			<p className="mt-0.5 text-12md text-subtle [overflow-wrap:anywhere]">
				{notes.join(" ")}
			</p>
		</>
	);
}

function taskRow(row: TaskRow): RangeRow {
	const { allowance } = row;
	return modelRow(row, {
		note: formatCapShare(allowance.share),
		footing: capFooting[allowance.basis],
	});
}

function planGroup({ plan, rows }: PlanTasks): RangeGroup {
	return {
		id: plan.id,
		heading: <PlanHeading plan={plan} rows={rows} />,
		rows: rows.map(taskRow),
	};
}

/** Tasks each selected plan's weekly cap pays for, a group per plan. */
export function TasksChart({ plans }: { plans: readonly PlanTasks[] }) {
	return <RangeChart groups={plans.map(planGroup)} units={TASK_UNITS} />;
}
