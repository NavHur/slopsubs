import { cn } from "cn";
import {
	type ReactNode,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	FADE_PX,
	type Overflow,
	overflowOf,
	reuseOverflow,
	revealScrollLeft,
	wheelScrollLeft,
} from "./scrollGeometry";

/** Share of the row's width one arrow press scrolls; the rest stays as context. */
const ARROW_PAGE_SHARE = 0.8;

function fadeMask({ start, end }: Overflow): string | undefined {
	if (!start && !end) return undefined;
	const from = start ? `transparent, black ${FADE_PX}px` : "black";
	const to = end ? `black calc(100% - ${FADE_PX}px), transparent` : "black";
	return `linear-gradient(to right, ${from}, ${to})`;
}

function listenForWheel(frame: HTMLElement, row: HTMLElement) {
	// React's onWheel listener is passive, so it cannot stop the page
	// scrolling as well.
	function onWheel(event: WheelEvent) {
		const next = wheelScrollLeft(event, row);
		if (next === null) return;
		event.preventDefault();
		row.scrollLeft = next;
	}
	frame.addEventListener("wheel", onWheel, { passive: false });
	return () => frame.removeEventListener("wheel", onWheel);
}

/**
 * Lets a plain mouse wheel scroll the row sideways under the pointer. It
 * listens on `frame`, which holds the edge arrows as well as the row, so a
 * wheel turned over an arrow scrolls the row too.
 */
function useWheelScroll(
	frameRef: RefObject<HTMLElement | null>,
	rowRef: RefObject<HTMLElement | null>,
) {
	useEffect(() => {
		const frame = frameRef.current;
		const row = rowRef.current;
		if (!frame || !row) return undefined;
		return listenForWheel(frame, row);
	}, [frameRef, rowRef]);
}

/** Reports the row's hidden edges now, and whenever they may have changed. */
function watchOverflow(row: HTMLElement, report: (overflow: Overflow) => void) {
	function update() {
		report(overflowOf(row));
	}
	update();
	const observer = new ResizeObserver(update);
	observer.observe(row);
	if (row.firstElementChild) observer.observe(row.firstElementChild);
	row.addEventListener("scroll", update, { passive: true });
	// A font swap widens the content without resizing or scrolling the row.
	document.fonts.addEventListener("loadingdone", update);
	return () => {
		observer.disconnect();
		row.removeEventListener("scroll", update);
		document.fonts.removeEventListener("loadingdone", update);
	};
}

/** Tracks which ends of the row hide content; only a changed edge re-renders. */
function useOverflowEdges(ref: RefObject<HTMLElement | null>): Overflow {
	const [overflow, setOverflow] = useState<Overflow>({
		start: false,
		end: false,
	});

	useEffect(() => {
		const row = ref.current;
		if (!row) return undefined;
		return watchOverflow(row, (next) =>
			setOverflow((prev) => reuseOverflow(prev, next)),
		);
	}, [ref]);

	return overflow;
}

/** Scrolls the row, and only the row, to one of its controls. The row is
 * positioned, so `offsetLeft` measures from its own left edge. */
function revealControl(row: HTMLElement, control: HTMLElement) {
	row.scrollLeft = revealScrollLeft({
		left: control.offsetLeft,
		width: control.offsetWidth,
		scrollLeft: row.scrollLeft,
		clientWidth: row.clientWidth,
		margin: FADE_PX,
	});
}

function revealCurrent(row: HTMLElement) {
	const current = row.querySelector<HTMLElement>("[aria-current]");
	if (current) revealControl(row, current);
}

/** A keyboard user's place in the row comes before the current link. */
function revealFocusedOrCurrent(row: HTMLElement) {
	const focused = row.querySelector<HTMLElement>(":focus-visible");
	if (focused) revealControl(row, focused);
	else revealCurrent(row);
}

/** Reveals again after anything that can hide a control; returns the stop. */
function watchReveal(row: HTMLElement) {
	function reveal() {
		revealFocusedOrCurrent(row);
	}
	document.fonts.addEventListener("loadingdone", reveal);
	const observer = new ResizeObserver(reveal);
	observer.observe(row);
	// Removing a control moves the ones after it without resizing the row.
	if (row.firstElementChild) observer.observe(row.firstElementChild);
	return () => {
		observer.disconnect();
		document.fonts.removeEventListener("loadingdone", reveal);
	};
}

/** Whether the last reveal, if any, was for `key`. */
function isRevealed(
	last: { key: string | undefined } | null,
	key: string | undefined,
) {
	return last !== null && last.key === key;
}

/**
 * Reveals the current link when `selectedKey` changes. When web fonts finish
 * loading, or the row or its content resizes, any of which can hide a
 * control, reveals the keyboard-focused one, else the current link.
 */
function useRevealSelected(
	ref: RefObject<HTMLElement | null>,
	selectedKey: string | undefined,
) {
	// Null until the first reveal, so mounting reveals even with no key.
	const revealed = useRef<{ key: string | undefined }>(null);
	useEffect(() => {
		if (isRevealed(revealed.current, selectedKey)) return;
		revealed.current = { key: selectedKey };
		if (ref.current) revealCurrent(ref.current);
	}, [ref, selectedKey]);

	useEffect(() => {
		const row = ref.current;
		if (!row) return undefined;
		return watchReveal(row);
	}, [ref]);
}

type Edge = keyof Overflow;

const ARROWS = {
	start: {
		label: "Scroll left",
		path: "m15 6-6 6 6 6",
		inset: "-left-1.5",
		direction: -1,
	},
	end: {
		label: "Scroll right",
		path: "m9 6 6 6-6 6",
		// Below sm the caller's bleed reaches the window edge: stay inside it.
		inset: "-right-1.5 max-sm:right-0",
		direction: 1,
	},
} satisfies Record<
	Edge,
	{ label: string; path: string; inset: string; direction: -1 | 1 }
>;

function scrollRowPage(row: HTMLElement, direction: -1 | 1) {
	const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
	row.scrollBy({
		left: direction * row.clientWidth * ARROW_PAGE_SHARE,
		behavior: reduceMotion ? "instant" : "smooth",
	});
}

/**
 * A round arrow over one faded edge, for a mouse that cannot swipe. Left
 * out of the Tab order, since Tab already reaches, and reveals, every
 * control in the row.
 */
function EdgeArrow({
	edge,
	rowRef,
}: {
	edge: Edge;
	rowRef: RefObject<HTMLElement | null>;
}) {
	const arrow = ARROWS[edge];
	return (
		<button
			type="button"
			tabIndex={-1}
			aria-label={arrow.label}
			onClick={() => {
				if (rowRef.current) scrollRowPage(rowRef.current, arrow.direction);
			}}
			className={cn(
				"absolute top-1/2 hidden size-7 -translate-y-1/2 place-items-center rounded-full border border-line bg-bg text-muted transition-colors hover:text-fg pointer-fine:grid",
				arrow.inset,
			)}
		>
			<ArrowIcon path={arrow.path} />
		</button>
	);
}

function ArrowIcon({ path }: { path: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			className="size-3.5"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.75}
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={path} />
		</svg>
	);
}

/**
 * A single row of controls (links or buttons) that scrolls sideways instead
 * of widening the page, fading each edge that hides content, turning a
 * vertical mouse wheel into sideways scrolling and offering an arrow at each
 * hiding edge to fine pointers. It reveals a control that takes keyboard
 * focus, the `aria-current` one when `selectedKey` changes, and, on a font
 * load or resize, the keyboard-focused one, else the current one. `className`
 * places the whole control, arrows included, in its parent (a bleed margin
 * belongs here, so the arrows follow the fade); `rowClassName` styles the row.
 */
export function ScrollRow({
	selectedKey,
	className,
	rowClassName,
	children,
}: {
	selectedKey?: string;
	className?: string;
	rowClassName?: string;
	children: ReactNode;
}) {
	const frameRef = useRef<HTMLDivElement>(null);
	const ref = useRef<HTMLDivElement>(null);
	const overflow = useOverflowEdges(ref);
	useRevealSelected(ref, selectedKey);
	useWheelScroll(frameRef, ref);

	const mask = fadeMask(overflow);
	return (
		<div ref={frameRef} className={cn("relative flex min-w-0", className)}>
			<div
				ref={ref}
				className={cn(
					"relative min-w-0 overflow-x-auto [scrollbar-width:none]",
					rowClassName,
				)}
				style={{ maskImage: mask, WebkitMaskImage: mask }}
				// Chromium leaves a partly visible focused control where it is.
				onFocus={({ currentTarget, target }) => {
					if (target.matches(":focus-visible"))
						revealControl(currentTarget, target);
				}}
			>
				{children}
			</div>
			{overflow.start && <EdgeArrow edge="start" rowRef={ref} />}
			{overflow.end && <EdgeArrow edge="end" rowRef={ref} />}
		</div>
	);
}
