import { cn } from "cn";
import { nameFit } from "#/lib/nameFit";
import type { ModelGroup } from "#/lib/series";
import type { ChartFocus } from "./chartFocus";
import { FocusablePoint } from "./FocusablePoint";
import { isCompact, TAG_NAME_PX } from "./geometry";
import { type RovingItemProps, useRovingFocus } from "./rovingFocus";

const TAG_FONT_PX = 15;

/** Hover or focus previews the model; click, Enter or Space pins it. */
export function ModelTag({
	model,
	from,
	at,
	focus,
	roving,
}: {
	model: Pick<ModelGroup, "id" | "name" | "color">;
	from: [number, number];
	at: [number, number];
	focus: ChartFocus;
	/** Its place among the chart's tags, one roving group. */
	roving: RovingItemProps;
}) {
	const { pinned, faded, tagOpacity } = focus.model(model.id);
	return (
		<FocusablePoint
			aria-pressed={pinned}
			aria-label={`Highlight ${model.name}`}
			{...focus.modelTarget(model.id)}
			roving={roving}
			// A press on a label pins it rather than starting a camera turn.
			onPointerDown={(event) => event.stopPropagation()}
			style={{ color: model.color }}
		>
			<line
				x1={from[0] + 9}
				y1={from[1]}
				x2={at[0] - 6}
				y2={at[1]}
				className="stroke-grid transition-opacity"
				strokeWidth={2}
				opacity={tagOpacity}
				// It crosses other models' points, which stay theirs to press.
				pointerEvents="none"
			/>
			<TagName name={model.name} at={at} faded={faded} />
		</FocusablePoint>
	);
}

/** The tag's name in its model's colour, narrowed when it is long. */
function TagName({
	name,
	at,
	faded,
}: {
	name: string;
	at: [number, number];
	faded: boolean;
}) {
	const { stretch, size } = nameFit(name, TAG_NAME_PX / TAG_FONT_PX);
	const narrowed = stretch < 100;
	return (
		<text
			x={at[0]}
			y={at[1]}
			dy="0.32em"
			textLength={narrowed ? TAG_NAME_PX : undefined}
			lengthAdjust="spacingAndGlyphs"
			style={{
				fontSize: TAG_FONT_PX * size,
				fontStretch: `${narrowed ? stretch : 100}%`,
			}}
			className={cn(
				"font-black transition-colors group-focus-visible:underline",
				faded ? "fill-muted" : "fill-current",
			)}
		>
			{name}
		</text>
	);
}

/**
 * Below-chart legend when tags are hidden: one entry per model, the entries
 * one roving group that `hintId` tells how to move through.
 */
export function ModelLegend({
	models,
	focus,
	hintId,
	width,
}: {
	/** The chart's own, which lays the columns out, not the window's. */
	width: number;
	models: readonly ModelGroup[];
	focus: ChartFocus;
	hintId: string;
}) {
	const roving = useRovingFocus([models.map((model) => model.id)]);
	return (
		<ul
			aria-label="Models"
			aria-describedby={hintId}
			data-model-legend=""
			className={cn(
				"mt-3 grid gap-x-3 text-16md font-black",
				isCompact(width) ? "grid-cols-2" : "grid-cols-3",
			)}
		>
			{models.map((model) => (
				<li key={model.id} className="min-w-0">
					<LegendButton model={model} focus={focus} roving={roving(model.id)} />
				</li>
			))}
		</ul>
	);
}

function LegendButton({
	model,
	focus,
	roving,
}: {
	model: ModelGroup;
	focus: ChartFocus;
	roving: RovingItemProps;
}) {
	const { pinned, faded } = focus.model(model.id);
	return (
		<button
			{...roving}
			type="button"
			aria-pressed={pinned}
			onClick={() => focus.toggleModel(model.id)}
			style={{ color: faded ? "var(--muted)" : model.color }}
			className="min-h-9 w-full cursor-pointer text-left leading-tight [overflow-wrap:anywhere] transition-colors aria-pressed:underline pointer-coarse:min-h-11"
		>
			{model.name}
		</button>
	);
}
