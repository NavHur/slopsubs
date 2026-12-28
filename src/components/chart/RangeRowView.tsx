import { cn } from "cn";
import { onActivationKey } from "./chartFocus";
import { FocusablePoint } from "./FocusablePoint";
import { FootingDot } from "./FootingDot";
import { FOOTING_LABEL } from "./footingLabel";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import { LINE_STYLE } from "./lineStyle";
import { PlottedPoints } from "./nearestArea";
import { PointTarget } from "./PointTarget";
import {
	COLUMN_GAP_PX,
	type RangeLayout,
	type RangeScale,
} from "./rangeGeometry";
import type { RangeDot, RangeGroup, RangeRow, RangeUnits } from "./rangeRows";
import { dotKey, type DotSelection } from "./rangeSelection";
import type { RovingItemProps } from "./rovingFocus";

/** A group's rows under its heading. */
export function Group({
	group,
	...rowProps
}: Omit<RowProps, "row" | "keyForDot"> & { group: RangeGroup }) {
	return (
		<div className="flex flex-col">
			{group.heading && <div className="pt-6 pb-2">{group.heading}</div>}
			{group.rows.map((row) => (
				<Row
					key={row.id}
					row={row}
					keyForDot={(id) => dotKey(group, row, id)}
					{...rowProps}
				/>
			))}
		</div>
	);
}

function rangeText(dots: readonly RangeDot[], units: RangeUnits): string {
	const values = dots.map((d) => d.value);
	const low = units.format(Math.min(...values));
	const high = units.format(Math.max(...values));
	return low === high ? low : `${low}–${high}`;
}

type RowProps = {
	row: RangeRow;
	layout: RangeLayout;
	x: RangeScale;
	ticks: number[];
	units: RangeUnits;
	selection: DotSelection;
	/** A dot's key in the chart's roving group and its pin. */
	keyForDot: (id: string) => string;
	roving: (key: string) => RovingItemProps;
};

export function Row(props: RowProps) {
	const { row, layout, units, selection, keyForDot } = props;
	function dotAt(key: string | null) {
		return key === null
			? undefined
			: row.dots.find((d) => keyForDot(d.id) === key);
	}
	const shown =
		dotAt(selection.active.preview) ?? dotAt(selection.active.pinned);
	const range = rangeText(row.dots, units);
	const value = shown ? readingText(shown, units) : range;
	return (
		<div
			className={cn(
				"grid items-center border-b-2 border-grid text-17md",
				layout.compact && "pt-2.5",
			)}
			style={{ gridTemplateColumns: layout.columns, columnGap: COLUMN_GAP_PX }}
		>
			<RowLabel row={row} />
			<RangeTrack {...props} />
			<RowValue
				value={value}
				widths={[range, ...row.dots.map((d) => readingText(d, units))]}
				className={cn(
					shown && "underline decoration-2 underline-offset-4",
					layout.compact && "col-start-2 row-start-1",
				)}
			/>
		</div>
	);
}

function readingText(dot: RangeDot, units: RangeUnits): string {
	return `${dot.label} ${units.format(dot.value)}`;
}

/**
 * The value cell, as wide as its widest text in `widths`, so that reading a
 * dot never re-wraps the label beside it and moves the track from under it.
 */
function RowValue({
	value,
	widths,
	className,
}: {
	value: string;
	widths: string[];
	className: string;
}) {
	return (
		<span
			className={cn(
				"grid justify-end justify-items-end font-bold whitespace-nowrap tabular-nums",
				className,
			)}
		>
			{widths.map((text) => (
				// Drawn by CSS, so the unread texts are not part of the page's text.
				<span
					key={text}
					data-width={text}
					className="invisible col-start-1 row-start-1 after:content-[attr(data-width)]"
				/>
			))}
			<span className="col-start-1 row-start-1">{value}</span>
		</span>
	);
}

/** Wraps, so a long model and plan never push the row past its width. */
function RowLabel({ row }: { row: RangeRow }) {
	return (
		<span className="leading-tight [overflow-wrap:anywhere]">
			<b className="mr-2" style={{ color: row.color }}>
				{row.label}
			</b>
			{row.note && <span className="inline-block">{row.note}</span>}
		</span>
	);
}

const ROW_TRACK_PX = 38;
/** The rule under a row, which a downloaded image doesn't draw. */
const ROW_RULE_PX = 2;
const TRACK_MIDDLE_PX = ROW_TRACK_PX / 2;
const DOT_RADIUS = 6;

/** A row's dots along the shared axis, in a named group. */
function RangeTrack(props: RowProps) {
	const { row, layout, x, ticks } = props;
	return (
		<LabelledGroupSvg
			width={layout.trackWidth}
			height={ROW_TRACK_PX}
			aria-label={trackLabel(row)}
			className={cn(
				"pointer-events-none block overflow-visible",
				layout.compact && "col-span-full",
			)}
		>
			<Gridlines x={x} ticks={ticks} />
			<Span row={row} x={x} />
			<PlottedPoints
				value={row.dots.map((dot) => ({
					id: dot.id,
					x: x(dot.value),
					y: TRACK_MIDDLE_PX,
				}))}
			>
				{row.dots.map((dot) => (
					<Dot key={dot.id} dot={dot} {...props} />
				))}
			</PlottedPoints>
		</LabelledGroupSvg>
	);
}

function trackLabel(row: RangeRow) {
	return [
		row.label,
		row.note,
		row.footing !== "api" && FOOTING_LABEL[row.footing],
	]
		.filter(Boolean)
		.join(", ");
}

/** The axis's ticks, run over the rule under the row to the next row's. */
function Gridlines({ x, ticks }: { x: RangeScale; ticks: number[] }) {
	return ticks.map((tick) => (
		<line
			key={tick}
			x1={x(tick)}
			x2={x(tick)}
			y1={0}
			y2={ROW_TRACK_PX + ROW_RULE_PX}
			className="stroke-grid"
		/>
	));
}

/** The line joining the row's lowest and highest figures. */
function Span({ row, x }: { row: RangeRow; x: RangeScale }) {
	const xs = row.dots.map((d) => x(d.value));
	return (
		<line
			x1={Math.min(...xs)}
			x2={Math.max(...xs)}
			y1={TRACK_MIDDLE_PX}
			y2={TRACK_MIDDLE_PX}
			stroke={row.color}
			{...LINE_STYLE[row.footing]}
		/>
	);
}

/** One effort's dot: hover or focus reads it, a press pins it. */
function Dot({
	dot,
	row,
	x,
	units,
	selection: { active, onPreview, onPin },
	keyForDot,
	roving,
}: Omit<RowProps, "layout" | "ticks"> & { dot: RangeDot }) {
	const key = keyForDot(dot.id);
	function show() {
		onPreview(key);
	}
	function hide() {
		onPreview(null);
	}
	function pin() {
		onPin(key);
	}
	return (
		<FocusablePoint
			aria-label={`${dot.label}: ${units.format(dot.value)} ${units.spoken}`}
			onMouseEnter={show}
			onMouseLeave={hide}
			onFocus={show}
			onBlur={hide}
			onClick={pin}
			onKeyDown={onActivationKey(pin)}
			aria-pressed={active.pinned === key}
			roving={roving(key)}
		>
			<PointTarget id={dot.id} x={x(dot.value)} y={TRACK_MIDDLE_PX} />
			<FootingDot
				footing={row.footing}
				cx={x(dot.value)}
				cy={TRACK_MIDDLE_PX}
				r={DOT_RADIUS}
				color={row.color}
			/>
		</FocusablePoint>
	);
}
