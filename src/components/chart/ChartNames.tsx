import { cn } from "cn";
import { familyLabId } from "#/lib/families";
import type { ModelGroup } from "#/lib/series";
import { ProviderLogo } from "../ProviderLogo";
import type { ChartFocus } from "./chartFocus";
import { ColorDot } from "./ColorDot";
import { FocusablePoint } from "./FocusablePoint";
import { type RovingItemProps, useRovingFocus } from "./rovingFocus";

const TAG_LOGO_SIZE = 14;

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
	const emphasis = focus.model(model.id);
	return (
		<FocusablePoint
			aria-pressed={emphasis.pinned}
			aria-label={`Highlight ${model.name}`}
			{...focus.modelTarget(model.id)}
			roving={roving}
			// A press on a label pins it rather than starting a camera turn.
			onPointerDown={(event) => event.stopPropagation()}
			style={{ color: model.color }}
		>
			<TagContent model={model} from={from} at={at} emphasis={emphasis} />
		</FocusablePoint>
	);
}

/** The tag's leader, logo and name. */
function TagContent({
	model,
	from,
	at,
	emphasis,
}: {
	model: Pick<ModelGroup, "id" | "name">;
	from: [number, number];
	at: [number, number];
	emphasis: ReturnType<ChartFocus["model"]>;
}) {
	const { faded, tagOpacity } = emphasis;
	return (
		<>
			<g opacity={tagOpacity} className="transition-opacity">
				<line
					x1={from[0] + 6}
					y1={from[1]}
					x2={at[0] - 6}
					y2={at[1]}
					className="stroke-grid"
				/>
				<ProviderLogo
					lab={familyLabId(model.id)}
					x={at[0]}
					y={at[1] - TAG_LOGO_SIZE / 2}
					size={TAG_LOGO_SIZE}
				/>
			</g>
			<text
				x={at[0] + TAG_LOGO_SIZE + 5}
				y={at[1]}
				dy="0.32em"
				className={cn(
					"text-13md font-medium transition-colors group-focus-visible:underline",
					faded ? "fill-subtle" : "fill-fg",
				)}
			>
				{model.name}
			</text>
		</>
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
}: {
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
			className="mt-3 grid grid-cols-2 gap-x-3 gap-y-0.5 text-14md font-medium"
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
	const { pinned, faded, legendOpacity } = focus.model(model.id);
	return (
		<button
			{...roving}
			type="button"
			aria-pressed={pinned}
			onClick={() => focus.toggleModel(model.id)}
			className="flex min-h-8 w-full items-center gap-2 text-left"
		>
			<span
				className="flex items-center gap-2 transition-opacity"
				style={{ opacity: legendOpacity }}
			>
				<ColorDot color={model.color} />
				<ProviderLogo lab={familyLabId(model.id)} />
			</span>
			<span
				className={cn(
					"truncate transition-colors",
					faded ? "text-subtle" : "text-fg",
				)}
			>
				{model.name}
			</span>
		</button>
	);
}
