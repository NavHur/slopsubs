import {
	type RefObject,
	useEffect,
	useEffectEvent,
	useMemo,
	useReducer,
	useState,
} from "react";
import type { FamilyId } from "#/domain/model";
import type { ValuePoint } from "#/domain/value";
import { isTextEntryTarget } from "#/lib/textEntry";
import { pointRef } from "#/lib/view";
import {
	type Emphasis,
	emphasisOf,
	NOTHING_RESTING,
	type RestingEmphasis,
	type ShownDetails,
	shownDetails,
} from "./emphasis";
import {
	type FocusChange,
	type FocusState,
	type FocusTarget,
	NO_FOCUS,
	type PointPins,
	type PreviewSource,
	pointKey,
	updateFocus,
} from "./focusState";
import { usePinLink } from "./pinLink";
import { type RovingItemProps, useRovingFocus } from "./rovingFocus";

/** What the handlers read of a focus event and of a key press. */
type FocusedElement = {
	currentTarget: { matches: (selector: string) => boolean };
};
type KeyPress = { key: string; shiftKey: boolean; preventDefault: () => void };

/** What a part spreads on a point's or model's button so it can be singled out. */
type TargetHandlers = {
	onMouseEnter: () => void;
	onMouseLeave: () => void;
	onFocus: (event: FocusedElement) => void;
	onBlur: () => void;
	/** Shift on a point holds it against the pin. */
	onClick: (event?: { shiftKey: boolean }) => void;
	onKeyDown: (event: KeyPress) => void;
};

/** A model's label also ends its previews when it unmounts, since it then
 * never sends mouseleave or blur. */
type ModelTargetHandlers = TargetHandlers & {
	ref: (element: Element | null) => () => void;
};

/**
 * A chart's focus: what the visitor singled out, how every part draws for
 * it, and the handlers that change it. The parts take this one value.
 */
export type ChartFocus = Emphasis & {
	/** The point whose details show, and the pinned one it is weighed against. */
	details: ShownDetails | null;
	closeDetails: () => void;
	/** Toggles whether the next point pressed is held against the pin. */
	toggleCompareNext: () => void;
	comparingNext: boolean;
	toggleModel: (modelId: FamilyId) => void;
	/** Hover or focus previews the model; click, Enter or Space pins it. */
	modelTarget: (modelId: FamilyId) => ModelTargetHandlers;
	/** Hover or keyboard focus previews the point's details; click, Enter or
	 * Space pins them, and with Shift holds them against the pin. The points
	 * are one roving group, a line per model. */
	pointTarget: (
		point: ValuePoint,
	) => TargetHandlers & { "aria-pressed": boolean; roving: RovingItemProps };
};

export type { RestingEmphasis, ShownDetails };

/**
 * Pins and previews of the models and points in `points`, forgotten when
 * they leave it. While details or model pins show, Escape meant for `chart`
 * closes the details first, then the pins.
 */
export function useChartFocus(
	chart: RefObject<HTMLElement | null>,
	points: readonly ValuePoint[],
	resting: RestingEmphasis = NOTHING_RESTING,
	/** Runs after a press on a point, by pointer or key. */
	onPointPress: () => void = doNothing,
): ChartFocus {
	const [state, dispatch] = useFocusState(points);
	const details = shownDetails(state, points);
	const closeDetails = useDismissals(chart, state, details, dispatch);
	const modelTarget = useModelTargets(dispatch);
	const pointTarget = usePointTargets(points, state.points, {
		dispatch,
		onPress: onPointPress,
	});
	return {
		...emphasisOf(state, details, resting),
		details,
		closeDetails,
		toggleCompareNext: () => dispatch({ type: "toggleHoldNext" }),
		comparingNext: state.points.holdNext,
		toggleModel: (modelId) =>
			dispatch({ type: "toggle", target: { kind: "model", modelId } }),
		modelTarget,
		pointTarget,
	};
}

/** What is singled out, pruned to `points` and in step with the page's link. */
function useFocusState(points: readonly ValuePoint[]): [FocusState, Dispatch] {
	const [held, dispatch] = useReducer(updateFocus, NO_FOCUS);
	const [prunedFor, setPrunedFor] = useState(points);
	let state = held;
	if (prunedFor !== points) {
		// Forget what left the chart before this render commits, and draw this
		// render without it too, so no part is asked to place a point gone.
		const prune = { type: "prune", points } as const;
		setPrunedFor(points);
		dispatch(prune);
		state = updateFocus(held, prune);
	}
	return [useLinkedState(state, points, dispatch), dispatch];
}

/** `state` with the link's pins adopted, when the link brings new ones. */
function useLinkedState(
	state: FocusState,
	points: readonly ValuePoint[],
	dispatch: Dispatch,
): FocusState {
	const refs = useMemo(
		() =>
			new Map(
				points.map((p) => [pointKey(p), pointRef(p.lineKey, p.benchmark.id)]),
			),
		[points],
	);
	const incoming = usePinLink(state.points, refs);
	if (!incoming) return state;
	const event = { type: "link", ...incoming } as const;
	dispatch(event);
	return updateFocus(state, event);
}

/** Lets Escape close the details, then the model pins; returns the former. */
function useDismissals(
	chart: RefObject<HTMLElement | null>,
	state: FocusState,
	details: ShownDetails | null,
	dispatch: Dispatch,
) {
	function closeDetails() {
		dispatch({ type: "closeDetails" });
	}
	useChartEscape(chart, [
		{ open: details !== null, close: closeDetails },
		{
			open: state.models.pinned.length > 0,
			close: () => dispatch({ type: "clearModels" }),
		},
	]);
	return closeDetails;
}

/** What a point's handlers call. */
type PointActions = { dispatch: Dispatch; onPress: () => void };

function doNothing() {
	// The chart has nothing to do after a press.
}

function usePointTargets(
	points: readonly ValuePoint[],
	{ pinned, held }: PointPins,
	actions: PointActions,
): ChartFocus["pointTarget"] {
	const roving = useRovingFocus(pointLines(points));
	return (point) => {
		const key = pointKey(point);
		return {
			...pointHandlers(point, actions),
			"aria-pressed": key === pinned || key === held,
			roving: roving(key),
		};
	};
}

/** The points' keys, a line per model in its own order. */
function pointLines(points: readonly ValuePoint[]) {
	return Array.from(
		Map.groupBy(points, (p) => p.benchmark.family).values(),
		(line) => line.map(pointKey),
	);
}

type Dispatch = (event: FocusChange) => void;

function targetHandlers(dispatch: Dispatch, target: FocusTarget) {
	function preview(source: PreviewSource) {
		return () => {
			dispatch({ type: "preview", source, target });
		};
	}
	function endPreview(source: PreviewSource) {
		return () => {
			dispatch({ type: "endPreview", source, target });
		};
	}
	function toggle() {
		dispatch({ type: "toggle", target });
	}
	return {
		preview,
		endPreview,
		handlers: {
			onMouseEnter: preview("hover"),
			onMouseLeave: endPreview("hover"),
			onFocus: preview("focus"),
			onBlur: endPreview("focus"),
			onClick: toggle,
			onKeyDown: onActivationKey(toggle),
		},
	};
}

/** A mouse press focuses a point too, so only keyboard focus previews it. */
function pointHandlers(
	point: ValuePoint,
	{ dispatch, onPress }: PointActions,
): TargetHandlers {
	const { preview, handlers } = targetHandlers(dispatch, {
		kind: "point",
		point,
	});
	function hold() {
		dispatch({ type: "hold", point });
	}
	function press(event?: { shiftKey: boolean }) {
		if (event?.shiftKey) hold();
		else handlers.onClick();
		onPress();
	}
	return {
		...handlers,
		onFocus: onKeyboardFocus(preview("focus")),
		onClick: press,
		onKeyDown: onActivationKey(press),
	};
}

/**
 * One set of handlers per model, kept across renders so the ref's cleanup
 * runs only when the label really unmounts.
 */
function useModelTargets(dispatch: Dispatch) {
	const [cache] = useState(() => new Map<FamilyId, ModelTargetHandlers>());
	return (modelId: FamilyId) => {
		const cached = cache.get(modelId);
		if (cached) return cached;
		const { endPreview, handlers } = targetHandlers(dispatch, {
			kind: "model",
			modelId,
		});
		const target = {
			...handlers,
			ref: () => () => {
				endPreview("hover")();
				endPreview("focus")();
			},
		};
		cache.set(modelId, target);
		return target;
	};
}

/** A key handler that runs `action` on Enter or Space, as a button does. */
export function onActivationKey(action: (event: KeyPress) => void) {
	return (event: KeyPress) => {
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		action(event);
	};
}

function onKeyboardFocus(action: () => void) {
	return (event: FocusedElement) => {
		if (event.currentTarget.matches(":focus-visible")) action();
	};
}

/**
 * Escape meant for the chart, not for a text field or for the sheet that made
 * the chart inert.
 */
function isChartEscape(event: KeyboardEvent, chart: HTMLElement | null) {
	return (
		event.key === "Escape" &&
		!isTextEntryTarget(event.target) &&
		!chart?.closest("[inert]")
	);
}

/** Something Escape closes while it is `open`. */
type Dismissable = { open: boolean; close: () => void };

/** While any layer is open, Escape closes the first open one, so the layers
 * peel off in order. */
export function useChartEscape(
	chart: RefObject<HTMLElement | null>,
	layers: readonly Dismissable[],
) {
	const closeFirst = useEffectEvent(() => layers.find((l) => l.open)?.close());
	const enabled = layers.some((l) => l.open);
	useEffect(() => {
		if (!enabled) return undefined;
		function onKeyDown(event: KeyboardEvent) {
			if (isChartEscape(event, chart.current)) closeFirst();
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [enabled, chart]);
}
