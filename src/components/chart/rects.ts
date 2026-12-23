export type Box = { width: number; height: number };
export type Point = { x: number; y: number };
export type Insets = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

export type Rect = { left: number; top: number; width: number; height: number };

/** The inner rectangle left clear inside `bounds` by `insets`. */
export function insetRect(bounds: Box, insets: Insets): Rect {
	return {
		left: insets.left,
		top: insets.top,
		width: Math.max(0, bounds.width - insets.left - insets.right),
		height: Math.max(0, bounds.height - insets.top - insets.bottom),
	};
}

/** A span of `size` placed as near `start` as fits between `min` and `max`. */
export function clampSpan(
	start: number,
	size: number,
	min: number,
	max: number,
): number {
	return Math.max(min, Math.min(start, max - size));
}

/** Whether two boxes come within `gap` px of each other. */
export function overlaps(a: Rect, b: Rect, gap = 2): boolean {
	return (
		a.left < b.left + b.width + gap &&
		b.left < a.left + a.width + gap &&
		a.top < b.top + b.height + gap &&
		b.top < a.top + a.height + gap
	);
}
