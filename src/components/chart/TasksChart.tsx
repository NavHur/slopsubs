import { use } from "react";
import { PlanSource, PlanSources, SourceRow } from "#/components/PlanSources";
import type { PlanTasks, TaskRow } from "#/domain/ranges";
import {
	usagePromotionsOn,
	unsampledNote,
	type WeeklyAllowance,
} from "#/domain/value";
import { familyName, type ModelColor } from "#/lib/families";
import { capFooting } from "#/lib/footing";
import {
	formatCapShare,
	formatCost,
	formatCount,
	formatDay,
	formatFasterFill,
} from "#/lib/format";
import { ModelColorContext } from "./chartColors";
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
			return `${allowance.source}, averaged over the weeks of a month.`;
		case "measured":
			return "Measured from our own usage samples.";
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
	return `${formatCost(fullest)} a week at API prices`;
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

/** Links to what the heading says of the plan's price, cap and promotions. */
function PlanLinks({ plan, rows }: PlanHeadingProps) {
	const families = rows.map((row) => row.family);
	return (
		<SourceRow className="mt-1 text-14md">
			<PlanSources plan={plan} basis={rows[0].allowance.basis} />
			{usagePromotionsOn(plan, families).map((promotion) => (
				<PlanSource key={promotion.url} plan={plan} href={promotion.url}>
					Promo source
				</PlanSource>
			))}
		</SourceRow>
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
			<p className="flex flex-wrap items-baseline gap-x-3 text-16md">
				<b className="text-20md">{plan.label}</b>
				<span>{capText(allowance)}</span>
				<b className="font-bold">{`${allowance.basis} cap`}</b>
			</p>
			<p className="mt-0.5 max-w-[110ch] text-14md text-muted [overflow-wrap:anywhere]">
				{notes.join(" ")}
			</p>
			<PlanLinks plan={plan} rows={rows} />
		</>
	);
}

function taskRow(row: TaskRow, colorOf: ModelColor): RangeRow {
	const { allowance } = row;
	return modelRow(
		row,
		{
			note: formatCapShare(allowance.share),
			footing: capFooting[allowance.basis],
		},
		colorOf,
	);
}

function planGroup({ plan, rows }: PlanTasks, colorOf: ModelColor): RangeGroup {
	return {
		id: plan.id,
		heading: <PlanHeading plan={plan} rows={rows} />,
		rows: rows.map((row) => taskRow(row, colorOf)),
	};
}

/** Tasks each selected plan's weekly cap pays for, a group per plan. */
export function TasksChart({ plans }: { plans: readonly PlanTasks[] }) {
	const colorOf = use(ModelColorContext);
	const groups = plans.map((plan) => planGroup(plan, colorOf));
	return <RangeChart groups={groups} units={TASK_UNITS} />;
}
