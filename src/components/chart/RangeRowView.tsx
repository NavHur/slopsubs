import { cn } from "cn";
import { onActivationKey } from "./chartFocus";
import { ColorDot } from "./ColorDot";
import { FocusablePoint } from "./FocusablePoint";
import { FootingDot } from "./FootingDot";
import { FOOTING_LABEL } from "./footingLabel";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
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
			{group.heading && (
				<div className="pt-4 pb-1 text-13md">{group.heading}</div>
			)}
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
	const value = shown
		? `${shown.label} ${units.format(shown.value)}`
		: rangeText(row.dots, units);
	return (
		<div
			className="grid items-center border-b border-line py-1.5 text-13md"
			style={{ gridTemplateColumns: layout.columns, columnGap: COLUMN_GAP_PX }}
		>
			<RowLabel row={row} />
			<RangeTrack {...props} />
			<span
				className={cn(
					"whitespace-nowrap text-right tabular-nums",
					shown ? "text-fg" : "text-muted",
					layout.compact && "col-start-2 row-start-1",
				)}
			>
				{value}
			</span>
		</div>
	);
}

function RowLabel({ row }: { row: RangeRow }) {
	return (
		// Wraps, so a long model and plan never push the row past its width.
		<span className="flex min-w-0 items-center gap-1.5">
			<ColorDot color={row.color} />
			<RowName row={row} />
		</span>
	);
}

function RowName({ row }: { row: RangeRow }) {
	return (
		<span className="min-w-0 [overflow-wrap:anywhere]">
			{row.label}
			{row.note && <span className="ml-1 text-muted">{`· ${row.note}`}</span>}
		</span>
	);
}

const ROW_TRACK_PX = 24;
const TRACK_MIDDLE_PX = ROW_TRACK_PX / 2;
const DOT_RADIUS = 4.5;
/** Touch-sized target around each dot. */
const DOT_HIT_RADIUS = 11;

/** A row's dots along the shared axis, in a named group. */
function RangeTrack(props: RowProps) {
	const { row, layout, x, ticks } = props;
	return (
		<LabelledGroupSvg
			width={layout.trackWidth}
			height={ROW_TRACK_PX}
			aria-label={trackLabel(row)}
			className={cn(
				"block overflow-visible",
				layout.compact && "col-span-full",
			)}
		>
			<Gridlines x={x} ticks={ticks} />
			<Span row={row} x={x} />
			{row.dots.map((dot) => (
				<Dot key={dot.id} dot={dot} {...props} />
			))}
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

function Gridlines({ x, ticks }: { x: RangeScale; ticks: number[] }) {
	return ticks.map((tick) => (
		<line
			key={tick}
			x1={x(tick)}
			x2={x(tick)}
			y1={0}
			y2={ROW_TRACK_PX}
			className="stroke-grid"
			strokeDasharray="2 3"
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
			strokeWidth={2}
			opacity={0.45}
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
			<circle
				cx={x(dot.value)}
				cy={TRACK_MIDDLE_PX}
				r={DOT_HIT_RADIUS}
				className="group-focus-visible:stroke-fg"
				fill="transparent"
			/>
			<FootingDot
				footing={row.footing}
				cx={x(dot.value)}
				cy={TRACK_MIDDLE_PX}
				r={DOT_RADIUS}
				color={row.color}
				className="group-aria-pressed:stroke-fg"
			/>
		</FocusablePoint>
	);
}
