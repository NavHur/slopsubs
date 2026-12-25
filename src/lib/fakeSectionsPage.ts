import { act } from "@testing-library/react";
import { vi } from "vite-plus/test";
import { createFakeObservers } from "./fakeIntersectionObserver";
import { requireValue } from "./requireValue";
import { SCROLL_END_ID } from "./useSectionNav";

const VIEWPORT = 1000;
const END_OFFSET = 2600;
export const SECTIONS = [
	{ id: "cost", offset: 0, height: 800 },
	{ id: "tasks", offset: 800, height: 300 },
	{ id: "ranked", offset: 1100, height: 1500 },
] as const;
export type Id = (typeof SECTIONS)[number]["id"];

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** A matchMedia that matches only the reduced-motion query, and only when `reduced`. */
export function motionPreference(reduced: boolean) {
	return (query: string) => ({
		matches: reduced && query === REDUCED_MOTION_QUERY,
	});
}

/** A section element at `offset` that records its scroll and heading focus calls. */
function sectionElement(
	id: string,
	offset: number,
	height: number,
	scrollY: () => number,
) {
	const heading = document.createElement("h2");
	const element = document.createElement("section");
	element.id = id;
	element.append(heading);
	document.body.append(element);
	function span() {
		const top = offset - scrollY();
		return { top, bottom: top + height };
	}
	return Object.assign(element, {
		heading: Object.assign(heading, { focus: vi.fn<() => void>() }),
		span,
		getBoundingClientRect: () => new DOMRect(0, span().top, 0, height),
		scrollIntoView: vi.fn<() => void>(),
	});
}

function sizeScroller(scroller: Element) {
	Object.defineProperties(scroller, {
		scrollHeight: { configurable: true, value: END_OFFSET + 1 },
		clientHeight: { configurable: true, value: VIEWPORT },
	});
}

/** Moves the sections into a column that scrolls, beside a sidebar. */
function splitColumns(sections: Iterable<Element>) {
	const main = Object.assign(document.createElement("main"), {
		span: () => ({ top: 0, bottom: VIEWPORT }),
	});
	main.style.overflowY = "auto";
	main.append(...sections);
	sizeScroller(main);
	const aside = document.createElement("aside");
	document.body.append(main, aside);
	return { main, aside };
}

/** A page of the three sections and the end marker, scrolled by `scrollTo`. */
export function buildSectionsPage() {
	let scrollY = 0;
	const fake = createFakeObservers(() => VIEWPORT);
	function element(id: string, offset: number, height: number) {
		return sectionElement(id, offset, height, () => scrollY);
	}
	const elements = new Map<string, ReturnType<typeof element>>([
		...SECTIONS.map((s) => [s.id, element(s.id, s.offset, s.height)] as const),
		[SCROLL_END_ID, element(SCROLL_END_ID, END_OFFSET, 1)],
	]);
	sizeScroller(document.documentElement);
	let scroller: EventTarget = document;
	vi.stubGlobal("IntersectionObserver", fake.FakeIntersectionObserver);
	vi.stubGlobal("innerHeight", VIEWPORT);
	vi.stubGlobal("matchMedia", motionPreference(true));
	return {
		/** A rendered section's element, whose scroll and heading focus calls are recorded. */
		section: (id: Id) => requireValue(elements.get(id), `section ${id}`),
		/** Gives the sections a scroller beside a sidebar, as a wide screen does. */
		splitColumns: () => {
			const columns = splitColumns(elements.values());
			scroller = columns.main;
			return columns;
		},
		/** Scrolls the page to `y` and lets the observers see it. */
		scrollTo: (y: number) => {
			scrollY = y;
			act(() => fake.deliver());
		},
		/** The reader's scroll event, which the page fires on every scroll. */
		fireScroll: () => {
			act(() => {
				scroller.dispatchEvent(new Event("scroll"));
			});
		},
	};
}

/** Dispatches the reader's `input` on `target`, from where it bubbles. */
export function send(input: Event, target: EventTarget = document.body) {
	act(() => {
		target.dispatchEvent(input);
	});
}

export function wheel() {
	return new Event("wheel", { bubbles: true, cancelable: true });
}

export function key(name: string) {
	const init = { key: name, bubbles: true, cancelable: true };
	return new KeyboardEvent("keydown", init);
}

/** Lets the jump's window run out. */
export function expireJump() {
	act(() => {
		vi.advanceTimersByTime(1000);
	});
}
