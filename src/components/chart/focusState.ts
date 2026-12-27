import type { FamilyId } from "#/domain/model";
import type { ValuePoint } from "#/domain/value";

/** Where a preview comes from; each source keeps its own slot. */
export type PreviewSource = "hover" | "focus";

/** What the pointer and keyboard hold of one kind of target, and which of them
 * reached its own last. */
type Previews<T> = {
	hovered: T | null;
	focused: T | null;
	latest: PreviewSource;
};

const SOURCE_SLOT = { hover: "hovered", focus: "focused" } as const;

/**
 * What the visitor singled out on a chart. Clicking a model pins it beside
 * any already pinned (in pin order, never repeated); clicking a point pins it
 * alone, by key, so the pin survives the rebuild of every point. Hover and
 * focus preview one more of each over the pins. With a point pinned, a
 * Shift press holds another against it, and `holdNext` makes the next press
 * hold the point it lands on, for touch, which has no Shift.
 */
export type FocusState = {
	models: Previews<FamilyId> & { pinned: readonly FamilyId[] };
	points: Previews<ValuePoint> & {
		pinned: string | null;
		/** Held against the pin; never set without one. */
		held: string | null;
		holdNext: boolean;
	};
};

/** The pinned point and the one held against it, by key. */
export type PointPins = Pick<FocusState["points"], "pinned" | "held">;

export type FocusTarget =
	| { kind: "model"; modelId: FamilyId }
	| { kind: "point"; point: ValuePoint };

export type FocusChange =
	| { type: "preview"; source: PreviewSource; target: FocusTarget }
	| { type: "endPreview"; source: PreviewSource; target: FocusTarget }
	| { type: "toggle"; target: FocusTarget }
	| { type: "hold"; point: ValuePoint }
	| { type: "toggleHoldNext" }
	| ({ type: "link" } & PointPins)
	| { type: "closeDetails" }
	| { type: "clearModels" }
	| { type: "prune"; points: readonly ValuePoint[] };

const NO_MODELS: FocusState["models"] = {
	pinned: [],
	hovered: null,
	focused: null,
	latest: "hover",
};
const NO_POINTS: FocusState["points"] = {
	pinned: null,
	held: null,
	holdNext: false,
	hovered: null,
	focused: null,
	latest: "hover",
};
export const NO_FOCUS: FocusState = { models: NO_MODELS, points: NO_POINTS };

export function pointKey(point: ValuePoint) {
	return `${point.lineKey}/${point.benchmark.id}`;
}

/** The target that shows: with the pointer on one and the keyboard on another,
 * the one reached last. */
export function shownPreview<T>({ hovered, focused, latest }: Previews<T>) {
	return latest === "focus" ? (focused ?? hovered) : (hovered ?? focused);
}

export function updateFocus(state: FocusState, event: FocusChange): FocusState {
	switch (event.type) {
		case "preview":
			return previewed(state, event.source, event.target);
		case "endPreview":
			return previewEnded(state, event.source, event.target);
		case "toggle":
			return event.target.kind === "model"
				? { ...state, models: toggleModel(state.models, event.target.modelId) }
				: { ...state, points: pressPoint(state.points, event.target.point) };
		case "hold":
			return { ...state, points: holdPoint(state.points, event.point) };
		case "toggleHoldNext":
			return {
				...state,
				points: { ...state.points, holdNext: !state.points.holdNext },
			};
		case "link":
			return { ...state, points: applyLinkedPins(state.points, event) };
		case "closeDetails":
			return { ...state, points: NO_POINTS };
		case "clearModels":
			return { ...state, models: NO_MODELS };
		case "prune":
			return pruned(state, event.points);
		default:
			return event satisfies never;
	}
}

function previewed(
	state: FocusState,
	source: PreviewSource,
	target: FocusTarget,
): FocusState {
	const slot = SOURCE_SLOT[source];
	const { models, points } = state;
	return target.kind === "model"
		? {
				...state,
				models: { ...models, [slot]: target.modelId, latest: source },
			}
		: { ...state, points: { ...points, [slot]: target.point, latest: source } };
}

/** A leave can arrive after that source already moved to another target. */
function previewEnded(
	state: FocusState,
	source: PreviewSource,
	target: FocusTarget,
): FocusState {
	const slot = SOURCE_SLOT[source];
	if (target.kind === "model") {
		if (state.models[slot] !== target.modelId) return state;
		return { ...state, models: { ...state.models, [slot]: null } };
	}
	const held = state.points[slot];
	if (!held || pointKey(held) !== pointKey(target.point)) return state;
	return { ...state, points: { ...state.points, [slot]: null } };
}

/** Pins the model beside the others, or unpins it. Unpinning also drops its
 * previews, so the unpin shows while the pointer is still on its label. */
function toggleModel(
	models: FocusState["models"],
	modelId: FamilyId,
): FocusState["models"] {
	if (!models.pinned.includes(modelId)) {
		return { ...models, pinned: [...models.pinned, modelId] };
	}
	function unless(id: FamilyId | null) {
		return id === modelId ? null : id;
	}
	return {
		...models,
		pinned: models.pinned.filter((id) => id !== modelId),
		hovered: unless(models.hovered),
		focused: unless(models.focused),
	};
}

/** A press holds the point when `holdNext` asks it to, else toggles its pin. */
function pressPoint(
	points: FocusState["points"],
	point: ValuePoint,
): FocusState["points"] {
	return points.holdNext
		? holdPoint(points, point)
		: togglePoint(points, point);
}

/** Pins the point in place of any other, dropping what was held against it.
 * Unpinning drops both previews too, so the click visibly closes the details. */
function togglePoint(
	points: FocusState["points"],
	point: ValuePoint,
): FocusState["points"] {
	const key = pointKey(point);
	if (points.pinned === key) return NO_POINTS;
	return { ...points, pinned: key, held: null, holdNext: false };
}

/** Holds the point against the pin, or lets it go if already held. With no
 * pin, or on the pin itself, there is nothing to hold it against, so the
 * press toggles the pin as a plain one would. */
function holdPoint(
	points: FocusState["points"],
	point: ValuePoint,
): FocusState["points"] {
	const key = pointKey(point);
	if (points.pinned === null || points.pinned === key) {
		return togglePoint(points, point);
	}
	const held = points.held === key ? null : key;
	return { ...points, held, holdNext: false };
}

function applyLinkedPins(
	points: FocusState["points"],
	{ pinned, held }: PointPins,
): FocusState["points"] {
	if (pinned === points.pinned && held === points.held) return points;
	if (pinned === null) return NO_POINTS;
	return { ...points, pinned, held: held === pinned ? null : held };
}

/**
 * The state with every model and point that left the chart dropped, and the
 * previewed points swapped for their rebuilt copies. Unchanged parts keep
 * their identity, so a prune that drops nothing changes nothing.
 */
function pruned(state: FocusState, points: readonly ValuePoint[]): FocusState {
	const plotted = new Set(points.map((p) => p.benchmark.family));
	const current = new Map(points.map((p) => [pointKey(p), p]));
	const models = plottedModels(state.models, plotted);
	const shown = plottedPoints(state.points, current);
	if (models === state.models && shown === state.points) return state;
	return { models, points: shown };
}

function plottedModels(
	models: FocusState["models"],
	plotted: ReadonlySet<FamilyId>,
): FocusState["models"] {
	function keep(id: FamilyId | null) {
		return id !== null && plotted.has(id) ? id : null;
	}
	const next = {
		...models,
		pinned: models.pinned.filter((id) => plotted.has(id)),
		hovered: keep(models.hovered),
		focused: keep(models.focused),
	};
	const unchanged =
		next.pinned.length === models.pinned.length &&
		next.hovered === models.hovered &&
		next.focused === models.focused;
	return unchanged ? models : next;
}

function plottedPoints(
	points: FocusState["points"],
	current: ReadonlyMap<string, ValuePoint>,
): FocusState["points"] {
	function renewed(point: ValuePoint | null) {
		return point && (current.get(pointKey(point)) ?? null);
	}
	const next = {
		...points,
		hovered: renewed(points.hovered),
		focused: renewed(points.focused),
		...plottedPins(points, current),
	};
	const unchanged =
		next.hovered === points.hovered &&
		next.focused === points.focused &&
		next.pinned === points.pinned &&
		next.held === points.held &&
		next.holdNext === points.holdNext;
	return unchanged ? points : next;
}

/** The pins still plotted; a held point goes with its pin. */
function plottedPins(
	points: FocusState["points"],
	current: ReadonlyMap<string, ValuePoint>,
): Pick<FocusState["points"], "pinned" | "held" | "holdNext"> {
	function plotted(key: string | null) {
		return key !== null && current.has(key) ? key : null;
	}
	const pinned = plotted(points.pinned);
	if (pinned === null) return { pinned, held: null, holdNext: false };
	return { pinned, held: plotted(points.held), holdNext: points.holdNext };
}
