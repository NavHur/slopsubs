import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { onFirstSectionScroll, restsAt } from "./sectionScroll";
import { useJumpWindow } from "./useJumpWindow";

/** How far down the viewport a section's top must have risen to count as in view. */
const READING_LINE = 0.4;

/**
 * What the observers last saw: whether each rendered section's top has
 * reached the reading line, and whether the scroller is at its end.
 */
export type Sighting<T extends string> = {
	reached: ReadonlyMap<T, boolean>;
	atEnd: boolean;
};

/**
 * The section in view: the last one whose top has reached the reading line, or
 * the last one at all once the scroller is at its end (a short last section
 * can never bring its top up to the line). Sections not seen are not rendered.
 */
export function sectionInView<T extends string>(
	ids: readonly T[],
	seen: Sighting<T>,
): T | undefined {
	const shown = ids.filter((id) => seen.reached.has(id));
	if (seen.atEnd) return shown.at(-1);
	return shown.findLast((id) => seen.reached.get(id)) ?? shown[0];
}

/** The nearest ancestor that scrolls on its own; null when the page scrolls. */
function scrollerOf(el: Element): Element | null {
	for (let p = el.parentElement; p; p = p.parentElement) {
		const { overflowY } = getComputedStyle(p);
		if (overflowY === "auto" || overflowY === "scroll") return p;
	}
	return null;
}

/** Whether the scroller, or the page when there is none, has more to scroll. */
function canScroll(scroller: Element | null): boolean {
	const el = scroller ?? document.scrollingElement ?? document.documentElement;
	return el.scrollHeight > el.clientHeight;
}

/**
 * The element at the very end of the scrolling content, a pixel high: it
 * intersects the viewport once the scroller is within a pixel of its end.
 */
export const SCROLL_END_ID = "sections-end";

/** The sections of `ids` that are rendered, with their elements. */
function renderedSections<T extends string>(ids: readonly T[]) {
	return ids.flatMap((id) => {
		const el = document.getElementById(id);
		return el ? [{ id, el }] : [];
	});
}

/** The observer root box runs from here down to the reading line: past any page. */
const ABOVE_PAGE_PX = 1_000_000;
const BELOW_LINE_PERCENT = Math.round((1 - READING_LINE) * 100);

/** What `observeSections` keeps current: a Sighting whose map it fills in. */
type Tracked<T extends string> = {
	reached: Map<T, boolean>;
	atEnd: boolean;
};

/** The observer root and margin that put the reading line at 40% of the window. */
type LineBox = { root: Element | null; margin: string };

/**
 * The box from far above the page down to the reading line. The page scrolls
 * in the viewport, whose percent margin follows its size. A scroller is the
 * root, or its own clip would hide the sections above it; its margin is in
 * pixels, to put the line where the window's 40% is rather than the scroller's.
 */
function lineBoxOf(scroller: Element | null): LineBox {
	if (!scroller) {
		return {
			root: null,
			margin: `${ABOVE_PAGE_PX}px 0px -${BELOW_LINE_PERCENT}% 0px`,
		};
	}
	const { top } = scroller.getBoundingClientRect();
	const bottom = top + scroller.clientTop + scroller.clientHeight;
	const line = Math.round(window.innerHeight * READING_LINE - bottom);
	return { root: scroller, margin: `${ABOVE_PAGE_PX}px 0px ${line}px 0px` };
}

/**
 * Watches each section against the box down to the reading line, so a section
 * meets it exactly when its top has reached the line, however far one jump
 * moves it: a section that skips a narrower band would send no entry.
 */
function observeReached<T extends string>(
	sections: ReturnType<typeof renderedSections<T>>,
	box: LineBox,
	seen: Tracked<T>,
	onChange: (seen: Sighting<T>) => void,
) {
	const idOf = new Map<Element, T>(sections.map(({ id, el }) => [el, id]));
	const observer = new IntersectionObserver(
		(entries) => {
			for (const { target, isIntersecting } of entries) {
				const id = idOf.get(target);
				if (id) seen.reached.set(id, isIntersecting);
			}
			onChange(seen);
		},
		{ root: box.root, rootMargin: box.margin },
	);
	for (const { el } of sections) observer.observe(el);
	return observer;
}

/** Watches the end marker, which says whether the scroller is at its end. */
function observeEnd<T extends string>(
	scroller: Element | null,
	endMarker: Element | null,
	seen: Tracked<T>,
	onChange: (seen: Sighting<T>) => void,
) {
	const observer = new IntersectionObserver((entries) => {
		const marker = entries.at(-1);
		if (!marker) return;
		seen.atEnd = marker.isIntersecting && canScroll(scroller);
		onChange(seen);
	});
	if (endMarker) observer.observe(endMarker);
	return observer;
}

/** The scroller shared by the rendered sections, if there are any. */
function sectionScroller<T extends string>(
	sections: ReturnType<typeof renderedSections<T>>,
) {
	return sections[0] ? scrollerOf(sections[0].el) : null;
}

export class MissingScrollEnd extends Data.TaggedError("MissingScrollEnd")<{
	message: string;
}> {}

const findEndMarker = Effect.fnUntraced(function* (count: number) {
	const marker = document.getElementById(SCROLL_END_ID);
	if (count > 0 && !marker)
		return yield* new MissingScrollEnd({
			message: `#${SCROLL_END_ID} is not rendered`,
		});
	return marker;
});

/**
 * Keeps `seen` current from IntersectionObserver entries and calls `onChange`
 * after each update. The section observer reads no layout; the end check
 * reads it once per crossing of the scroller's end. The scroller and the
 * line's margin come from the layout at the time, so `isCurrent` says when a
 * resize has moved them.
 */
export function observeSections<T extends string>(
	ids: readonly T[],
	onChange: (seen: Sighting<T>) => void,
	seen: Tracked<T> = { reached: new Map(), atEnd: false },
) {
	return Effect.gen(function* () {
		const sections = renderedSections(ids);
		const endMarker = yield* findEndMarker(sections.length);
		const scroller = sectionScroller(sections);
		const box = lineBoxOf(scroller);
		const observers = [
			observeReached(sections, box, seen, onChange),
			observeEnd(scroller, endMarker, seen, onChange),
		];
		return {
			seen,
			scrollTarget: scroller ?? document,
			isCurrent: () => {
				const now = sectionScroller(sections);
				return now === scroller && lineBoxOf(now).margin === box.margin;
			},
			stop: () => {
				for (const observer of observers) observer.disconnect();
			},
		};
	});
}

/**
 * `observeSections`, made again whenever a resize moves the scroller (at a
 * breakpoint) or the reading line, keeping what the old observers saw.
 */
export function observeAcrossResizes<T extends string>(
	ids: readonly T[],
	onChange: (seen: Sighting<T>) => void,
) {
	return Effect.gen(function* () {
		let sections = yield* observeSections(ids, onChange);
		function onResize() {
			if (sections.isCurrent()) return;
			sections.stop();
			sections = Effect.runSync(observeSections(ids, onChange, sections.seen));
		}
		window.addEventListener("resize", onResize, { passive: true });
		return {
			seen: sections.seen,
			scrollTarget: () => sections.scrollTarget,
			stop: () => {
				window.removeEventListener("resize", onResize);
				sections.stop();
			},
		};
	});
}

/**
 * Calls `onCross` with the section in view whenever it changes, from the
 * reader's first scroll on. IntersectionObservers report each crossing of
 * the reading line and of the scroller's end, the only moments the section
 * in view can change, so nothing runs on the scroll events in between.
 * `reportAgain` reports the section in view even if it was the last reported,
 * for a caller that ignored that report. `reportUnlessRestingAt` does so only if a
 * jump to `id` did not land there, and `scrollTarget` what scrolls the sections.
 */
function useScrollSpy<T extends string>(
	ids: readonly T[],
	onCross: (id: T) => void,
) {
	const cross = useEffectEvent(onCross);
	const spy = useRef<ReturnType<typeof watchSectionCrossings<T>>>(null);
	useEffect(() => {
		const watch = watchSectionCrossings(ids, cross);
		spy.current = watch;
		return () => {
			spy.current = null;
			watch.stop();
		};
	}, [ids]);
	return {
		reportAgain: () => spy.current?.reportAgain(),
		scrollTarget: () => spy.current?.scrollTarget() ?? document,
		reportUnlessRestingAt: (id: T) => {
			if (spy.current?.isRestingAt(id) === false) spy.current.reportAgain();
		},
	};
}

/** Reports distinct crossings only after the reader's first scroll. */
function watchSectionCrossings<T extends string>(
	ids: readonly T[],
	onCross: (id: T) => void,
) {
	let reported: T | undefined;
	let scrolled = false;
	function report(seen: Sighting<T>) {
		if (!scrolled) return;
		const id = sectionInView(ids, seen);
		if (id === undefined || id === reported) return;
		reported = id;
		onCross(id);
	}
	const sections = Effect.runSync(observeAcrossResizes(ids, report));
	// Quiet until the reader first scrolls: a tall screen keeps its URL on
	// load even when a later section starts in view.
	const stopListening = onFirstSectionScroll(sections.scrollTarget, () => {
		scrolled = true;
		report(sections.seen);
	});
	return {
		reportAgain: () => {
			reported = undefined;
			report(sections.seen);
		},
		scrollTarget: sections.scrollTarget,
		isRestingAt: (id: T) =>
			restsAt(id, sections.scrollTarget(), sections.seen.atEnd),
		stop: () => {
			stopListening();
			sections.stop();
		},
	};
}

/** Brings a section into view, smoothly unless motion is reduced, and focuses its heading. */
function revealSection(section: HTMLElement) {
	const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
	section.scrollIntoView({
		behavior: reduceMotion.matches ? "auto" : "smooth",
	});
	section.querySelector("h2")?.focus({ preventScroll: true });
}

/** Jumps to a rendered section: opens the jump window, selects it, reveals it. */
function scrollToSection<T extends string>(
	id: T,
	beginJump: (id: T) => void,
	select: (id: T) => void,
) {
	const section = document.getElementById(id);
	if (!section) return;
	beginJump(id);
	select(id);
	revealSection(section);
}

/**
 * Jumps to the section named by the URL, at most once. The page calls it
 * once the link's view has settled, since anything the link renders above
 * the section moves it. `beginJump` runs first so the spy ignores the scroll.
 */
function useLinkedJump<T extends string>(
	current: T | undefined,
	onFound: (id: T) => void,
) {
	const linked = useRef(current);
	function jumpToLinked(beginJump: (id: T) => void) {
		const id = linked.current;
		if (!id) return;
		linked.current = undefined;
		beginJump(id);
		onFound(id);
		document.getElementById(id)?.scrollIntoView();
	}
	return {
		jumpToLinked,
		cancel: () => {
			linked.current = undefined;
		},
	};
}

/**
 * Scroll-spy navigation between page sections whose element ids are `ids`.
 * Reports the section in view through `onChange`; `jumpToLinked` scrolls to
 * `current` once, when the page has settled; and `scrollTo` jumps to a
 * section without reporting the ones it passes. The page
 * must render #SCROLL_END_ID as the scroller's last child; it throws when the
 * marker is missing.
 */
export function useSectionNav<T extends string>(
	ids: readonly T[],
	current: T | undefined,
	onChange: (id: T) => void,
) {
	// The page is prerendered at the top, so `current` takes over after mount.
	const [active, setActive] = useState<T>(ids[0]);
	const jump = useJumpWindow();
	function select(id: T) {
		setActive(id);
		if (id !== (current ?? ids[0])) onChange(id);
	}

	const linkedJump = useLinkedJump(current, setActive);
	const spy = useScrollSpy(ids, (id) => {
		if (jump.isOpen()) return;
		linkedJump.cancel();
		select(id);
	});
	function beginJump(id: T) {
		// The spy's reports went unheeded during the jump, so ask once more:
		// also when it runs out short of `id`, as after a scrollbar drag.
		jump.begin({
			sections: spy.scrollTarget(),
			onInterrupted: spy.reportAgain,
			onExpired: () => spy.reportUnlessRestingAt(id),
		});
	}
	function scrollTo(id: T) {
		scrollToSection(
			id,
			(target) => {
				linkedJump.cancel();
				beginJump(target);
			},
			select,
		);
	}

	return {
		active,
		scrollTo,
		jumpToLinked: () => linkedJump.jumpToLinked(beginJump),
	};
}
