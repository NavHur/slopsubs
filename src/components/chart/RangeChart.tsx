import { useId, useState } from "react";
import { RangeAxis } from "./RangeAxis";
import { rangeLayout, rangeScale, rangeTicks } from "./rangeGeometry";
import type { RangeGroup, RangeUnits } from "./rangeRows";
import { Group } from "./RangeRowView";
import { dotKey, useRangePin } from "./rangeSelection";
import { useRovingFocus } from "./rovingFocus";
import { RovingHint } from "./RovingHint";
import { useChartRef } from "./useChartRef";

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
	const scale = rangeFrame(groups, width);
	const { layout, x, ticks } = scale;
	const rowProps = {
		...scale,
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
			<RangeAxis layout={layout} x={x} ticks={ticks} units={units} />
			<fieldset
				aria-label={units.axisLabel}
				aria-describedby={hintId}
				className="flex min-w-0 flex-col"
			>
				{groups.map((group) => (
					<Group key={group.id} group={group} roving={roving} {...rowProps} />
				))}
			</fieldset>
			<RovingHint id={hintId} items="points" />
		</div>
	);
}

/** The track's layout and the log scale every row shares. */
function rangeFrame(groups: readonly RangeGroup[], width: number) {
	const layout = rangeLayout(width);
	const values = groups.flatMap((g) => g.rows.flatMap((r) => r.dots));
	const x = rangeScale(
		values.map((d) => d.value),
		layout.trackWidth,
	);
	return { layout, x, ticks: rangeTicks(x) };
}
