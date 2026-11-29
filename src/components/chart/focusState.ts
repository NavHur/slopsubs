import type { FamilyId } from "#/domain/model";
import type { ValuePoint } from "#/domain/value";

/** Where a preview comes from; each source keeps its own slot. */
export type PreviewSource = "hover" | "focus";

/** What the pointer and keyboard hold of one kind of target. */
type Previews<T> = { hovered: T | null; focused: T | null };

const SOURCE_SLOT = { hover: "hovered", focus: "focused" } as const;

/**
 * What the visitor singled out on a chart. Clicking a model pins it beside
 * any already pinned (in pin order, never repeated); clicking a point pins it
 * alone, by key, so the pin survives the rebuild of every point. Hover and
 * focus preview one more of each over the pins.
 */
export type FocusState = {
	models: Previews<FamilyId> & { pinned: readonly FamilyId[] };
	points: Previews<ValuePoint> & { pinned: string | null };
};

export type FocusTarget =
	| { kind: "model"; modelId: FamilyId }
	| { kind: "point"; point: ValuePoint };

export type FocusChange =
	| { type: "preview"; source: PreviewSource; target: FocusTarget }
	| { type: "endPreview"; source: PreviewSource; target: FocusTarget }
	| { type: "toggle"; target: FocusTarget }
	| { type: "closeDetails" }
	| { type: "clearModels" }
	| { type: "prune"; points: readonly ValuePoint[] };

const NO_MODELS: FocusState["models"] = {
	pinned: [],
	hovered: null,
	focused: null,
};
const NO_POINTS: FocusState["points"] = {
	pinned: null,
	hovered: null,
	focused: null,
};
export const NO_FOCUS: FocusState = { models: NO_MODELS, points: NO_POINTS };

export const pointKey = (point: ValuePoint) =>
	`${point.seriesId}/${point.benchmark.id}`;

export function updateFocus(state: FocusState, event: FocusChange): FocusState {
	switch (event.type) {
		case "preview":
			return previewed(state, event.source, event.target);
		case "endPreview":
			return previewEnded(state, event.source, event.target);
		case "toggle":
			return event.target.kind === "model"
				? { ...state, models: toggleModel(state.models, event.target.modelId) }
				: { ...state, points: togglePoint(state.points, event.target.point) };
		case "closeDetails":
			return { ...state, points: NO_POINTS };
		case "clearModels":
			return { ...state, models: NO_MODELS };
		case "prune":
			return pruned(state, event.points);
	}
}

function previewed(
	state: FocusState,
	source: PreviewSource,
	target: FocusTarget,
): FocusState {
	const slot = SOURCE_SLOT[source];
	return target.kind === "model"
		? { ...state, models: { ...state.models, [slot]: target.modelId } }
		: { ...state, points: { ...state.points, [slot]: target.point } };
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
	const unless = (id: FamilyId | null) => (id === modelId ? null : id);
	return {
		pinned: models.pinned.filter((id) => id !== modelId),
		hovered: unless(models.hovered),
		focused: unless(models.focused),
	};
}

/** Pins the point in place of any other. Unpinning drops both previews too,
 * so the click visibly closes the details. */
function togglePoint(
	points: FocusState["points"],
	point: ValuePoint,
): FocusState["points"] {
	const key = pointKey(point);
	return points.pinned === key ? NO_POINTS : { ...points, pinned: key };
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
	const keep = (id: FamilyId | null) =>
		id !== null && plotted.has(id) ? id : null;
	const next = {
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
	const renewed = (point: ValuePoint | null) =>
		point && (current.get(pointKey(point)) ?? null);
	const next = {
		hovered: renewed(points.hovered),
		focused: renewed(points.focused),
		pinned:
			points.pinned !== null && current.has(points.pinned)
				? points.pinned
				: null,
	};
	const unchanged =
		next.hovered === points.hovered &&
		next.focused === points.focused &&
		next.pinned === points.pinned;
	return unchanged ? points : next;
}
