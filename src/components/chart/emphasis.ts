import type { FamilyId } from "#/domain/model";
import type { ValuePoint } from "#/domain/value";
import type { Series } from "#/lib/series";
import { type FocusState, pointKey } from "./focusState";

/**
 * How far a faded line or point draws on each chart. The 3D chart fades
 * further because it also fades beaten options, to `BEATEN_OPACITY`, and a
 * model faded for focus must read fainter than those.
 */
const FADED_OPACITY = { value: 0.15, tradeoff: 0.12 } as const;
/** An option another is no worse than on every measure and better than on one. */
const BEATEN_OPACITY = 0.25;
/**
 * A faded model's swatch, logo and leader line, on its tag beside the plot
 * and its entry in the legend below. Its name recolours instead, since it
 * stays a button and must keep 4.5:1.
 */
const FADED_TAG_OPACITY = 0.25;
const FADED_LEGEND_OPACITY = 0.4;

/**
 * The point whose details show and whether they stay open: it is pinned, or
 * held against the pin. A held comparison stays visible through previews.
 */
export type ShownDetails = {
	point: ValuePoint;
	pinned: boolean;
	selected: ValuePoint | null;
};

function previewPoint(state: FocusState["points"]) {
	return state.hovered ?? state.focused;
}

export function shownDetails(
	{ points: state }: FocusState,
	points: readonly ValuePoint[],
): ShownDetails | null {
	function find(key: string | null) {
		return key === null
			? null
			: (points.find((p) => pointKey(p) === key) ?? null);
	}
	const pinned = find(state.pinned);
	const point = find(state.held) ?? previewPoint(state) ?? pinned;
	if (!point) return null;
	const key = pointKey(point);
	const isPinned = key === state.pinned;
	return {
		point,
		pinned: isPinned || key === state.held,
		selected: isPinned ? null : pinned,
	};
}

/** The pinned models, then the previewed one if it is not pinned already. */
function highlightedModels({ models }: FocusState): readonly FamilyId[] {
	const preview = models.hovered ?? models.focused;
	if (preview === null || models.pinned.includes(preview)) return models.pinned;
	return [...models.pinned, preview];
}

function shownPointsOf(details: ShownDetails | null) {
	return details
		? [details.point, details.selected].filter((p) => p !== null)
		: [];
}

/**
 * What stays lit while nothing is singled out: on the cost and score chart,
 * the Pareto frontier's points and their models. Empty lights everything.
 */
export type RestingEmphasis = {
	lit: ReadonlySet<ValuePoint>;
	models: readonly FamilyId[];
};

export const NOTHING_RESTING: RestingEmphasis = { lit: new Set(), models: [] };

/** How a model's tag and legend entry draw. */
export type ModelEmphasis = {
	pinned: boolean;
	/** Its name draws in the subtle text colour. */
	faded: boolean;
	tagOpacity: number;
	legendOpacity: number;
};

/**
 * How a value-chart series draws: `opacity` fades the line and its points as
 * one group, so a hollow marker hides the line beneath it; under the resting
 * frontier, `lineOpacity` and `pointOpacity` fade them one by one instead.
 */
export type SeriesEmphasis = {
	opacity: number;
	lineOpacity: number | undefined;
	pointOpacity: (point: ValuePoint) => number | undefined;
};

const WHOLE: SeriesEmphasis = {
	opacity: 1,
	lineOpacity: undefined,
	pointOpacity: () => undefined,
};
const FADED_SERIES: SeriesEmphasis = {
	...WHOLE,
	opacity: FADED_OPACITY.value,
};

/**
 * Every emphasis rule, settled once per render: which models stay lit (those
 * of the shown points, else the highlighted ones, else the resting ones) and
 * how each tag, series, line and point draws for it.
 */
export function emphasisOf(
	state: FocusState,
	details: ShownDetails | null,
	resting: RestingEmphasis,
) {
	const shown = shownPointsOf(details);
	if (state.points.held && state.points.focused)
		shown.push(state.points.focused);
	const highlighted = highlightedModels(state);
	const lit = litModels(shown, highlighted, resting.models);
	function faded(family: FamilyId) {
		return lit.length > 0 && !lit.includes(family);
	}
	function isShown(point: ValuePoint) {
		return shown.includes(point);
	}
	return {
		isShown,
		preview: previewPoint(state.points),
		model: (id: FamilyId) =>
			modelEmphasis(state.models.pinned.includes(id), faded(id)),
		series: (series: Series) =>
			seriesEmphasis(series, shown, highlighted, resting.lit),
		/** A 3D chart effort line's opacity. */
		effortLine: (family: FamilyId, worthWeighing: boolean) =>
			optionOpacity(faded(family), worthWeighing),
		/** A 3D chart option's opacity; one whose details show stays solid. */
		option: (point: ValuePoint, worthWeighing: boolean) =>
			isShown(point)
				? 1
				: optionOpacity(faded(point.benchmark.family), worthWeighing),
	};
}

export type Emphasis = ReturnType<typeof emphasisOf>;

function modelEmphasis(pinned: boolean, faded: boolean): ModelEmphasis {
	if (!faded) return { pinned, faded, tagOpacity: 1, legendOpacity: 1 };
	return {
		pinned,
		faded,
		tagOpacity: FADED_TAG_OPACITY,
		legendOpacity: FADED_LEGEND_OPACITY,
	};
}

function litModels(
	shown: readonly ValuePoint[],
	highlighted: readonly FamilyId[],
	resting: readonly FamilyId[],
): readonly FamilyId[] {
	if (shown.length > 0)
		return [...new Set(shown.map((p) => p.benchmark.family))];
	return highlighted.length > 0 ? highlighted : resting;
}

/**
 * A series draws whole if it holds a shown point (the hovered one and any it
 * is compared with); with none shown, if it belongs to a highlighted model.
 * With neither, a resting frontier keeps only its own points lit.
 */
function seriesEmphasis(
	series: Series,
	shown: readonly ValuePoint[],
	highlighted: readonly FamilyId[],
	resting: ReadonlySet<ValuePoint>,
): SeriesEmphasis {
	function litIf(lit: boolean) {
		return lit ? WHOLE : FADED_SERIES;
	}
	if (shown.length > 0)
		return litIf(shown.some((p) => p.lineKey === series.id));
	if (highlighted.length > 0)
		return litIf(highlighted.includes(series.modelId));
	return resting.size === 0 ? WHOLE : restingPointsOnly(resting);
}

/** Fades the line and every point but the resting ones, each on its own. */
function restingPointsOnly(resting: ReadonlySet<ValuePoint>): SeriesEmphasis {
	function pointOpacity(point: ValuePoint) {
		return resting.has(point) ? 1 : FADED_OPACITY.value;
	}
	return { opacity: 1, lineOpacity: FADED_OPACITY.value, pointOpacity };
}

/** A 3D option or effort line fades while other models are lit, else when
 * beaten. */
function optionOpacity(faded: boolean, worthWeighing: boolean) {
	if (faded) return FADED_OPACITY.tradeoff;
	return worthWeighing ? 1 : BEATEN_OPACITY;
}
