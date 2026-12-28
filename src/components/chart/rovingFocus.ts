import { type KeyboardEvent, useId, useState } from "react";

/**
 * A roving group's items, line by line, each line's keys in order: a
 * model's points through its efforts, a range row's dots, or one line of
 * model tags.
 */
export type RovingLines = readonly (readonly string[])[];

/**
 * What one item of a roving group spreads. Only one item of the group takes
 * Tab, the one focused last (else the first); arrow keys move between them.
 */
export type RovingItemProps = {
	tabIndex: 0 | -1;
	"data-roving-group": string;
	"data-roving-key": string;
	onFocus: () => void;
	onKeyDown: (event: KeyboardEvent) => void;
};

type Center = { x: number; y: number };

type AlongLine = (line: readonly string[], at: number) => string | undefined;

/** Moves along a line: by one, or to its ends. Neither wraps. */
const ALONG_LINE = new Map<string, AlongLine>([
	["ArrowLeft", (line, at) => line[Math.max(at - 1, 0)]],
	["ArrowRight", (line, at) => line[Math.min(at + 1, line.length - 1)]],
	["Home", (line) => line[0]],
	["End", (line) => line.at(-1)],
]);

/** Moves to the line before or after. */
const ACROSS_LINES = new Map([
	["ArrowUp", -1],
	["ArrowDown", 1],
]);

/** In a group of one line, Up and Down step along it like Left and Right. */
const ONE_LINE_ALIASES = new Map([
	["ArrowUp", "ArrowLeft"],
	["ArrowDown", "ArrowRight"],
]);

/**
 * The key `pressed` moves focus to from `from`: along its line, or to the
 * nearest item on the neighbouring line, measured by `centerOf`. A move past
 * an end stays on `from`; null means `pressed` does not move focus.
 */
export function rovingTarget(
	lines: RovingLines,
	from: string,
	pressed: string,
	centerOf: (key: string) => Center | undefined,
): string | null {
	const lineIndex = lines.findIndex((line) => line.includes(from));
	const line = lines[lineIndex];
	if (!line) return null;
	const key =
		lines.length === 1 ? (ONE_LINE_ALIASES.get(pressed) ?? pressed) : pressed;
	const along = ALONG_LINE.get(key);
	if (along) return along(line, line.indexOf(from)) ?? from;
	const step = ACROSS_LINES.get(key);
	if (step === undefined) return null;
	return acrossTarget(
		lines[lineIndex + step],
		line.indexOf(from),
		from,
		centerOf,
	);
}

/** The item of `next` nearest `from`, or `from` past the first or last line. */
function acrossTarget(
	next: readonly string[] | undefined,
	at: number,
	from: string,
	centerOf: (key: string) => Center | undefined,
): string {
	if (!next?.length) return from;
	return nearest(next, at, centerOf(from), centerOf);
}

/** Prefer the aligned item without positions or if tied for nearest.
 * Otherwise take the first nearest item. */
function nearest(
	line: readonly string[],
	at: number,
	origin: Center | undefined,
	centerOf: (key: string) => Center | undefined,
): string {
	const aligned = line[Math.min(at, line.length - 1)];
	if (!origin) return aligned;
	function distance(from: Center, key: string) {
		const c = centerOf(key);
		return c ? Math.hypot(c.x - from.x, c.y - from.y) : Infinity;
	}
	let best = aligned;
	for (const key of line) {
		if (distance(origin, key) < distance(origin, best)) best = key;
	}
	return best;
}

/** Every rendered item of the group, by key. */
function groupItems(group: string, from: Element) {
	const items = from.ownerDocument.querySelectorAll<HTMLElement | SVGElement>(
		`[data-roving-group="${group}"]`,
	);
	return new Map(
		Array.from(items, (item) => [item.dataset.rovingKey ?? "", item]),
	);
}

/** The rendered item with this key, in any group: a page draws one chart. */
export function rovingItem(key: string) {
	return document.querySelector<HTMLElement | SVGElement>(
		`[data-roving-key="${CSS.escape(key)}"]`,
	);
}

function centerOfElement(element: Element | undefined): Center | undefined {
	if (!element) return undefined;
	const box = element.getBoundingClientRect();
	return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** Moves focus from the item `from` as the pressed key says, if it is one
 * that moves focus. */
function moveFocus(
	event: KeyboardEvent,
	group: string,
	lines: RovingLines,
	from: string,
) {
	if (event.altKey || event.ctrlKey || event.metaKey) return;
	if (!ALONG_LINE.has(event.key) && !ACROSS_LINES.has(event.key)) return;
	const items = groupItems(group, event.currentTarget);
	const target = rovingTarget(lines, from, event.key, (key) =>
		centerOfElement(items.get(key)),
	);
	if (target === null) return;
	event.preventDefault();
	items.get(target)?.focus();
}

/** The item Tab enters at: the one focused last while it is still there. */
function tabbableKey(lines: RovingLines, active: string | null) {
	const keys = lines.flat();
	return active !== null && keys.includes(active) ? active : keys[0];
}

/**
 * A roving tabindex over `lines`: the group is one Tab stop, entered at the
 * item focused last, or the first while that item is gone. Arrow keys, Home
 * and End move focus between items and are kept from scrolling the page or
 * reaching the chart behind.
 */
export function useRovingFocus(lines: RovingLines) {
	const group = useId();
	const [active, setActive] = useState<string | null>(null);
	const tabbable = tabbableKey(lines, active);
	return (key: string): RovingItemProps => ({
		tabIndex: key === tabbable ? 0 : -1,
		"data-roving-group": group,
		"data-roving-key": key,
		onFocus: () => setActive(key),
		onKeyDown: (event) => moveFocus(event, group, lines, key),
	});
}
