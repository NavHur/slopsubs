import { cn } from "cn";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { useMemo } from "react";
import type { BenchmarkView } from "#/lib/benchmarks";
import type { Series } from "#/lib/series";
import type { Size } from "#/lib/useElementSize";
import {
	textWidth,
	TITLE_ROW_RISE_PX,
	TICK_LABEL_HEIGHT_PX,
} from "./axisLabels";
import {
	type AxisScale,
	chartLayout,
	compactRightPx,
	type ModelNaming,
	valueTagHeight,
} from "./geometry";
import { offScaleNote, onScale, SHORTEST_NOTE } from "./onScale";
import { usePlotFrame } from "./plotFrame";
import { ValuePlot } from "./ValuePlot";

export function ValueChart({
	series,
	scale,
	showPareto,
	showLabels,
	benchmark,
}: {
	/** The lines to draw, styled as the page draws them. */
	series: NonEmptyReadonlyArray<Series>;
	scale: AxisScale;
	showPareto: boolean;
	showLabels: boolean;
	/** The benchmark the points score on. */
	benchmark: BenchmarkView;
}) {
	const view = useMemo(() => onScale(series, scale), [series, scale]);
	const frame = usePlotFrame(view.series, {
		labels: showLabels,
		tagHeight: valueTagHeight,
	});
	const { ref, size, modelNaming } = frame;
	const { layout, note } = valueLayout({
		size,
		modelNaming,
		scale,
		offScale: view.offScale,
		benchmark,
	});

	return (
		<div
			ref={ref}
			// Only a tagged plot fills the section; a legend needs room below.
			className={cn(
				"relative",
				modelNaming === "tags" && "lg:min-h-0 lg:flex-1",
			)}
			data-chart-width={size.width}
		>
			<ValuePlot
				frame={frame}
				note={note}
				layout={layout}
				view={view}
				showPareto={showPareto}
				benchmark={benchmark}
			/>
		</div>
	);
}

/** The plot's layout on this scale, and where its off-scale note goes. */
function valueLayout({
	size,
	modelNaming,
	scale,
	offScale,
	benchmark,
}: {
	size: Size;
	modelNaming: ModelNaming;
	scale: AxisScale;
	offScale: boolean;
	benchmark: BenchmarkView;
}) {
	const base = chartLayout(size, modelNaming, compactRightPx[scale]);
	const { margin } = base;
	const noteY = margin.top - TITLE_ROW_RISE_PX;
	const note = offScaleNote(
		size.width - margin.left - margin.right - textWidth(benchmark.axisLabel),
	);
	// Without room for the note, the score title takes a row of its own.
	const extraTop = offScale && !note ? TICK_LABEL_HEIGHT_PX : 0;
	const layout = { ...base, margin: { ...margin, top: margin.top + extraTop } };
	return { layout, note: { text: note ?? SHORTEST_NOTE, y: noteY } };
}
