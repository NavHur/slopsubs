import { type PointerEvent, useRef } from "react";

/** How far along the slider a finger goes before it is dragging the thumb. */
const DRAG_PX = 6;

/** Where a finger came down, and the place it picked there, if any. */
type Touch = { x: number; y: number; picked?: number };

function touchAt({ pointerType, clientX, clientY }: PointerEvent) {
	return pointerType === "mouse" ? null : { x: clientX, y: clientY };
}

/** The touch once the finger has moved: over when it goes along the slider
 * rather than up or down the page. */
function touchMoved(touch: Touch | null, { clientX, clientY }: PointerEvent) {
	if (!touch) return null;
	const along = Math.abs(clientX - touch.x);
	const across = Math.abs(clientY - touch.y);
	return along > DRAG_PX && along > across ? null : touch;
}

/**
 * Holds back the place a finger picks on the slider until it lifts there or
 * moves along it. A browser moves the thumb at the first touch, and a finger
 * that only started there to scroll the page must leave the week alone.
 */
export function useTouchHold(onPick: (place: number) => void) {
	const touch = useRef<Touch | null>(null);
	return {
		pick(place: number) {
			if (touch.current) touch.current.picked = place;
			else onPick(place);
		},
		handlers: {
			onPointerDown(event: PointerEvent) {
				touch.current = touchAt(event);
			},
			onPointerMove(event: PointerEvent) {
				touch.current = touchMoved(touch.current, event);
			},
			onPointerUp() {
				const picked = touch.current?.picked;
				touch.current = null;
				if (picked !== undefined) onPick(picked);
			},
			onPointerCancel() {
				touch.current = null;
			},
		},
	};
}
