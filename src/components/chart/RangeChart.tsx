import { cn } from "cn";
import {
	type ReactNode,
	type RefObject,
	useId,
	useMemo,
	useState,
} from "react";
import type { FamilyId } from "#/domain/model";
import type { EffortValue } from "#/domain/ranges";
import { familyColor, familyName } from "#/lib/families";
import type { Footing } from "#/lib/footing";
import { pointRef } from "#/lib/view";
import { onActivationKey, useChartEscape } from "./chartFocus";
import { ColorDot } from "./ColorDot";
import { FocusablePoint } from "./FocusablePoint";
import { FOOTING_LABEL, FootingDot } from "./FootingDot";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import { usePinLink } from "./pinLink";
import {
	COLUMN_GAP_PX,
	type RangeLayout,
	type RangeScale,
	rangeLayout,
	rangeScale,
	rangeTicks,
} from "./rangeGeometry";
import { type RovingItemProps, useRovingFocus } from "./rovingFocus";
import { RovingHint } from "./RovingHint";
import { useChartRef } from "./useChartRef";

/** One effort's figure on a row. */
type RangeDot = { id: string; label: string; value: number };

/** One row: a model, or a model on a plan, with a dot per effort. */
export type RangeRow = {
	id: string;
	label: string;
	/** Muted text after the label, such as the plan or a cap share. */
	note?: string;
	color: string;
	/** What its figures rest on, which its dots' fill shows. */
	footing: Footing;
	/** Lowest effort first. */
	dots: RangeDot[];
};

/** A model's row, from its efforts; the caller sets what differs by chart. */
export function modelRow(
	{
		lineKey,
		family,
		efforts,
	}: { lineKey: string; family: FamilyId; efforts: EffortValue[] },
	{ note, footing }: Pick<RangeRow, "note" | "footing">,
): RangeRow {
	return {
		id: lineKey,
		label: familyName(family),
		note,
		color: familyColor(family),
		footing,
		dots: efforts.map(({ benchmark, value }) => ({
			id: benchmark.id,
			label: benchmark.effortLabel,
			value,
		})),
	};
}

export type RangeGroup = { id: string; heading?: ReactNode; rows: RangeRow[] };

/** How the chart reads its figures: "tasks a week", "per task". */
export type RangeUnits = {
	format: (value: number) => string;
	/** Names the axis, with its scale. */
	axisLabel: string;
	/** Follows a value read aloud: "410 tasks a week". */
	spoken: string;
};

const ROW_TRACK_PX = 24;
const DOT_RADIUS = 4.5;
/** Touch-sized target around each dot. */
const DOT_HIT_RADIUS = 11;

/**
 * A dot's key, for the chart's roving group and its pin; a row may recur
 * across groups.
 */
const dotKey = (group: RangeGroup, row: RangeRow, dotId: string) =>
	`${group.id}/${row.id}/${dotId}`;

/** The dot hovered or focused, and the one pinned, by key. */
type ActiveDots = { preview: string | null; pinned: string | null };

/** The active dots, and how a row's dots change them. */
type DotSelection = {
	active: ActiveDots;
	onPreview: (key: string | null) => void;
	onPin: (key: string) => void;
};

/** The pin after a press on `key`: that dot, or none if it was pinned. */
const toggled = (pinned: string | null, key: string) =>
	pinned === key ? null : key;

/** Each dot's key, and its ref in a link, which names its row and effort. */
function dotRefs(groups: readonly RangeGroup[]): Map<string, string> {
	const dots = groups.flatMap((group) =>
		group.rows.flatMap((row) =>
			row.dots.map(
				(dot) =>
					[dotKey(group, row, dot.id), pointRef(row.id, dot.id)] as const,
			),
		),
	);
	return new Map(dots);
}

/**
 * The pinned dot, kept in the page's link; it is forgotten when it leaves
 * the chart, and Escape meant for `chart` unpins it.
 */
function useRangePin(
	groups: readonly RangeGroup[],
	chart: RefObject<HTMLElement | null>,
) {
	const [stored, setPinned] = useState<string | null>(null);
	const refs = useMemo(() => dotRefs(groups), [groups]);
	let pinned = stored !== null && refs.has(stored) ? stored : null;
	if (pinned !== stored) setPinned(pinned);
	const incoming = usePinLink({ pinned, held: null }, refs);
	if (incoming) {
		pinned = incoming.pinned;
		setPinned(pinned);
	}
	useChartEscape(chart, [
		{ open: pinned !== null, close: () => setPinned(null) },
	]);
	const toggle = (key: string) => setPinned((current) => toggled(current, key));
	return { pinned, toggle };
}

/**
 * Rows of dots on a shared log axis, one per effort from lowest to highest,
 * joined by a line. Hovering or focusing a dot reads its effort and figure in
 * place of the row's range; clicking or tapping it pins that reading. The
 * dots are one roving group, a line per row, so the keyboard enters them once.
 */
export function RangeChart({
	groups,
	units,
}: {
	groups: readonly RangeGroup[];
	units: RangeUnits;
}) {
	const {
		ref,
		element,
		size: { width },
	} = useChartRef();
	const [preview, setPreview] = useState<string | null>(null);
	const pin = useRangePin(groups, element);
	const layout = rangeLayout(width);
	const values = groups.flatMap((g) => g.rows.flatMap((r) => r.dots));
	const x = rangeScale(
		values.map((d) => d.value),
		layout.trackWidth,
	);
	const ticks = rangeTicks(x);
	const rowProps = {
		layout,
		x,
		ticks,
		units,
		selection: {
			active: { preview, pinned: pin.pinned },
			onPreview: setPreview,
			onPin: pin.toggle,
		},
	};
	const roving = useRovingFocus(
		groups.flatMap((group) =>
			group.rows.map((row) => row.dots.map((d) => dotKey(group, row, d.id))),
		),
	);
	const hintId = useId();
	return (
		<div ref={ref} data-chart-width={width} className="flex flex-col">
			<Axis layout={layout} x={x} ticks={ticks} units={units} />
			<fieldset
				aria-label={units.axisLabel}
				aria-describedby={hintId}
				className="flex min-w-0 flex-col"
			>
				{groups.map((group) => (
					<div key={group.id} className="flex flex-col">
						{group.heading && (
							<div className="pt-4 pb-1 text-[13px]">{group.heading}</div>
						)}
						{group.rows.map((row) => (
							<Row
								key={row.id}
								row={row}
								keyForDot={(id) => dotKey(group, row, id)}
								roving={roving}
								{...rowProps}
							/>
						))}
					</div>
				))}
			</fieldset>
			<RovingHint id={hintId} items="points" />
		</div>
	);
}

function Axis({
	layout,
	x,
	ticks,
	units,
}: {
	layout: RangeLayout;
	x: RangeScale;
	ticks: number[];
	units: RangeUnits;
}) {
	return (
		<div
			className="grid items-end border-b border-line pb-1 text-[11px] text-subtle"
			style={{ gridTemplateColumns: layout.columns, columnGap: COLUMN_GAP_PX }}
		>
			<span className={layout.compact ? "col-span-2" : ""}>
				{units.axisLabel}
			</span>
			<svg
				width={layout.trackWidth}
				height={16}
				aria-hidden="true"
				className={cn("block overflow-visible", layout.compact && "col-span-2")}
			>
				{ticks.map((tick) => (
					<text
						key={tick}
						x={x(tick)}
						y={12}
						textAnchor="middle"
						className="fill-subtle text-[11px] tabular-nums"
					>
						{units.format(tick)}
					</text>
				))}
			</svg>
		</div>
	);
}

function rangeText(dots: readonly RangeDot[], units: RangeUnits): string {
	const values = dots.map((d) => d.value);
	const low = units.format(Math.min(...values));
	const high = units.format(Math.max(...values));
	return low === high ? low : `${low}–${high}`;
}

function Row({
	row,
	layout,
	x,
	ticks,
	units,
	selection,
	keyForDot,
	roving,
}: {
	row: RangeRow;
	layout: RangeLayout;
	x: RangeScale;
	ticks: number[];
	units: RangeUnits;
	selection: DotSelection;
	/** A dot's key in the chart's roving group and its pin. */
	keyForDot: (id: string) => string;
	roving: (key: string) => RovingItemProps;
}) {
	const dotAt = (key: string | null) =>
		key === null ? undefined : row.dots.find((d) => keyForDot(d.id) === key);
	const shown =
		dotAt(selection.active.preview) ?? dotAt(selection.active.pinned);
	const value = shown
		? `${shown.label} ${units.format(shown.value)}`
		: rangeText(row.dots, units);
	return (
		<div
			className="grid items-center border-b border-line py-1.5 text-[13px]"
			style={{ gridTemplateColumns: layout.columns, columnGap: COLUMN_GAP_PX }}
		>
			<span className="flex items-center gap-1.5 whitespace-nowrap">
				<ColorDot color={row.color} />
				<span>
					{row.label}
					{row.note && (
						<span className="ml-1 text-muted">{`· ${row.note}`}</span>
					)}
				</span>
			</span>
			<Track
				row={row}
				layout={layout}
				x={x}
				ticks={ticks}
				units={units}
				selection={selection}
				keyForDot={keyForDot}
				roving={roving}
			/>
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

function Track({
	row,
	layout,
	x,
	ticks,
	units,
	selection: { active, onPreview, onPin },
	keyForDot,
	roving,
}: {
	row: RangeRow;
	layout: RangeLayout;
	x: RangeScale;
	ticks: number[];
	units: RangeUnits;
	selection: DotSelection;
	keyForDot: (id: string) => string;
	roving: (key: string) => RovingItemProps;
}) {
	const xs = row.dots.map((d) => x(d.value));
	const mid = ROW_TRACK_PX / 2;
	const show = (dot: RangeDot) => () => onPreview(keyForDot(dot.id));
	const hide = () => onPreview(null);
	const pin = (dot: RangeDot) => () => onPin(keyForDot(dot.id));
	return (
		<LabelledGroupSvg
			width={layout.trackWidth}
			height={ROW_TRACK_PX}
			aria-label={[
				row.label,
				row.note,
				row.footing !== "api" && FOOTING_LABEL[row.footing],
			]
				.filter(Boolean)
				.join(", ")}
			className={cn(
				"block overflow-visible",
				layout.compact && "col-span-full",
			)}
		>
			{ticks.map((tick) => (
				<line
					key={tick}
					x1={x(tick)}
					x2={x(tick)}
					y1={0}
					y2={ROW_TRACK_PX}
					className="stroke-grid"
					strokeDasharray="2 3"
				/>
			))}
			<line
				x1={Math.min(...xs)}
				x2={Math.max(...xs)}
				y1={mid}
				y2={mid}
				stroke={row.color}
				strokeWidth={2}
				opacity={0.45}
			/>
			{row.dots.map((dot) => (
				<FocusablePoint
					key={dot.id}
					aria-label={`${dot.label}: ${units.format(dot.value)} ${units.spoken}`}
					onMouseEnter={show(dot)}
					onMouseLeave={hide}
					onFocus={show(dot)}
					onBlur={hide}
					onClick={pin(dot)}
					onKeyDown={onActivationKey(pin(dot))}
					aria-pressed={active.pinned === keyForDot(dot.id)}
					roving={roving(keyForDot(dot.id))}
				>
					<circle
						cx={x(dot.value)}
						cy={mid}
						r={DOT_HIT_RADIUS}
						className="group-focus-visible:stroke-fg"
						fill="transparent"
					/>
					<FootingDot
						footing={row.footing}
						cx={x(dot.value)}
						cy={mid}
						r={DOT_RADIUS}
						color={row.color}
						className="group-aria-pressed:stroke-fg"
					/>
				</FocusablePoint>
			))}
		</LabelledGroupSvg>
	);
}
