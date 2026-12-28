import { cn } from "cn";
import { use } from "react";
import type { ReactNode } from "react";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { ModelColorContext } from "./chartColors";
import {
	type Change,
	changeOf,
	CHIP_BACKGROUND,
	MISSING,
	pointMetricRows,
	type Row,
} from "./pointMetrics";
import { pricedOn } from "./pointPricing";

const TONE_CLASS = {
	better: "text-better",
	worse: "text-worse",
	same: "text-muted",
} as const;

export const ROW_LABEL_CLASS = "pt-1 text-left font-normal text-muted";
export const FIGURE_CLASS =
	"pt-1 pl-2 text-right font-bold whitespace-nowrap max-xs:pl-1";

/** The "Per task" table both point cards share: its head, divider, and body. */
export function PerTaskTable({
	heads,
	children,
	className,
}: {
	heads: ReactNode;
	children: ReactNode;
	className?: string;
}) {
	return (
		<table
			className={cn("mt-2 w-full tabular-nums max-xs:text-15md", className)}
		>
			<PerTaskHead heads={heads} />
			<tbody>{children}</tbody>
		</table>
	);
}

function PerTaskHead({ heads }: { heads: ReactNode }) {
	return (
		<thead>
			<tr className="border-b-2 border-grid align-bottom">
				<th scope="col" className="pb-1 text-left font-normal text-muted">
					Per task
				</th>
				{heads}
			</tr>
		</thead>
	);
}

/**
 * The selected (pinned) point's figures beside the hovered point's, each
 * column headed by its model, and a chip with how the hovered one compares,
 * coloured by whether that is better or worse. Rows neither point has a
 * figure for are left out. Columns take their content's width: figures and
 * chips stay on one line, and row labels and column heads wrap to make room.
 * `check-comparison-fit` renders the built page to confirm it at phone width.
 */
export function PointComparison({
	selected,
	hovered,
	view,
}: {
	selected: ValuePoint;
	hovered: ValuePoint;
	view: BenchmarkView;
}) {
	const rows = pointMetricRows([selected, hovered], view).filter(
		(row) => row.value(selected) !== null || row.value(hovered) !== null,
	);
	return (
		<PerTaskTable
			heads={
				<>
					<ModelHead point={selected} side="Selected" />
					<ModelHead point={hovered} side="Compared" />
					<ChangeHead />
				</>
			}
		>
			{rows.map((row) => (
				<ComparisonRow
					key={row.label}
					row={row}
					selected={selected}
					hovered={hovered}
				/>
			))}
		</PerTaskTable>
	);
}

function ChangeHead() {
	return (
		<th scope="col" className="pb-1 text-right">
			<span className="sr-only">Change</span>
		</th>
	);
}

function shown(value: number | null, row: Row) {
	return value === null ? MISSING : row.format(value);
}

/** One metric: both figures and how the hovered one compares. */
function ComparisonRow({
	row,
	selected,
	hovered,
}: {
	row: Row;
	selected: ValuePoint;
	hovered: ValuePoint;
}) {
	const a = row.value(selected);
	const b = row.value(hovered);
	return (
		<tr>
			<th scope="row" className={ROW_LABEL_CLASS}>
				{row.label}
			</th>
			<td className={FIGURE_CLASS}>{shown(a, row)}</td>
			<td className={FIGURE_CLASS}>{shown(b, row)}</td>
			<ChangeCell change={changeOf(row, b, a)} />
		</tr>
	);
}

function ChangeCell({ change }: { change: Change }) {
	return (
		<td className="pt-1 pl-2 text-right max-xs:pl-1">
			<ChangeChip change={change} />
		</td>
	);
}

function ChangeChip({ change }: { change: Change }) {
	const { text, tone } = change;
	return (
		<span
			className={cn(
				"px-1 py-px text-15md leading-tight font-bold whitespace-nowrap max-xs:px-0.5",
				TONE_CLASS[tone],
				CHIP_BACKGROUND[tone],
			)}
		>
			{text}
		</span>
	);
}

/**
 * A point's column head: its model in the chart's colour, and its effort and
 * pricing beneath. Screen readers hear which side it is first.
 */
function ModelHead({ point, side }: { point: ValuePoint; side: string }) {
	const { benchmark } = point;
	const detail = `${benchmark.effortLabel} · ${pricedOn(point, "API")}`;
	return (
		<th scope="col" className="pb-1 pl-2 text-right font-normal max-xs:pl-1">
			<span className="sr-only">{side}: </span>
			<b
				className="block leading-tight break-words"
				style={{ color: use(ModelColorContext)(benchmark.family) }}
			>
				{familyName(benchmark.family)}
			</b>
			<span className="block text-15md leading-tight text-muted">{detail}</span>
		</th>
	);
}
