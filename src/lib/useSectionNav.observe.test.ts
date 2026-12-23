import { Effect } from "effect";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { createFakeObservers, type FakeBox } from "./fakeIntersectionObserver";
import {
	observeAcrossResizes,
	observeSections,
	SCROLL_END_ID,
	sectionInView,
} from "./useSectionNav";

const VIEWPORT = 1000;
const SCROLLER_TOP = 100;
const READING_LINE_PX = 400;
// Content offsets (from the top of the scrolling content) and heights.
const SECTIONS = [
	{ id: "cost", offset: 0, height: 800 },
	{ id: "tasks", offset: 800, height: 300 },
	{ id: "ranked", offset: 1100, height: 1500 },
] as const;
const CONTENT_HEIGHT = 2601;
type Id = (typeof SECTIONS)[number]["id"];
const ids = SECTIONS.map((s) => s.id);

type Layout = "page" | "scroller";

/** The scrolling position and where the page scrolls. */
type View = { layout: Layout; scrollY: number };

function headerHeight({ layout }: View) {
	return layout === "scroller" ? SCROLLER_TOP : 0;
}

function buildScroller(view: View) {
	return {
		id: "scroller",
		overflowY: "auto",
		span: () => ({ top: headerHeight(view), bottom: VIEWPORT }),
		getBoundingClientRect: () => ({ top: headerHeight(view) }),
		clientTop: 0,
		get clientHeight() {
			return VIEWPORT - headerHeight(view);
		},
		scrollHeight: CONTENT_HEIGHT,
	};
}

function buildElements(view: View, scroller: ReturnType<typeof buildScroller>) {
	function element(id: string, offset: number, height: number) {
		return {
			id,
			get parentElement() {
				return view.layout === "scroller" ? scroller : null;
			},
			span: () => ({
				top: headerHeight(view) + offset - view.scrollY,
				bottom: headerHeight(view) + offset + height - view.scrollY,
			}),
			get clip() {
				return this.parentElement?.span();
			},
		};
	}
	return new Map<string, FakeBox & { id: string }>([
		...SECTIONS.map((s) => [s.id, element(s.id, s.offset, s.height)] as const),
		[SCROLL_END_ID, element(SCROLL_END_ID, CONTENT_HEIGHT - 1, 1)],
	]);
}

/** A page scrolled by `world.setScroll`, in the page or in a scroller below a header. */
function buildWorld(initial: Layout) {
	const view: View = { layout: initial, scrollY: 0 };
	const scroller = buildScroller(view);
	return {
		elements: buildElements(view, scroller),
		scroller,
		page: { scrollHeight: CONTENT_HEIGHT, clientHeight: VIEWPORT },
		maxScroll: () => CONTENT_HEIGHT - VIEWPORT + headerHeight(view),
		setScroll: (y: number) => (view.scrollY = y),
		/** Where `offset` into the content must scroll to for its top to sit at `top`. */
		scrollFor: (offset: number, top: number) =>
			headerHeight(view) + offset - top,
		setLayout: (next: Layout) => (view.layout = next),
	};
}

function stubBrowser(world: ReturnType<typeof buildWorld>) {
	const fake = createFakeObservers(() => VIEWPORT);
	vi.stubGlobal("IntersectionObserver", fake.FakeIntersectionObserver);
	const resizeListeners = new Set<() => void>();
	vi.stubGlobal("window", {
		innerHeight: VIEWPORT,
		addEventListener: (type: string, listener: () => void) => {
			if (type === "resize") resizeListeners.add(listener);
		},
		removeEventListener: (type: string, listener: () => void) => {
			if (type === "resize") resizeListeners.delete(listener);
		},
	});
	vi.stubGlobal("getComputedStyle", (el: { overflowY?: string }) => ({
		overflowY: el.overflowY ?? "visible",
	}));
	vi.stubGlobal("document", {
		getElementById: (id: string) => world.elements.get(id) ?? null,
		scrollingElement: world.page,
		documentElement: world.page,
	});
	return {
		...fake,
		resize: () => {
			for (const listener of resizeListeners) listener();
		},
	};
}

/** A tracked page, fresh for each test, and a way to scroll it. */
function useTrackedWorld(layout: Layout) {
	const world = buildWorld(layout);
	let fake: ReturnType<typeof stubBrowser>;
	let tracker: Effect.Success<ReturnType<typeof observeSections<Id>>>;

	beforeEach(() => {
		world.setLayout(layout);
		world.setScroll(0);
		fake = stubBrowser(world);
		tracker = Effect.runSync(observeSections(ids, vi.fn<() => void>()));
		fake.deliver();
	});

	afterEach(() => {
		tracker.stop();
		vi.unstubAllGlobals();
	});

	/** Scrolls to `y` and says which section the tracker reports. */
	function scrollTo(y: number) {
		world.setScroll(y === Infinity ? world.maxScroll() : y);
		fake.deliver();
		return sectionInView(ids, tracker.seen);
	}
	return { world, scrollTo };
}

describe.each<Layout>(["page", "scroller"])(
	"observeSections in the %s",
	(layout) => {
		const { world, scrollTo } = useTrackedWorld(layout);

		it("follows a reader scrolling down in small steps", () => {
			const steps = [0, 300, 500, 650, 1000, 1300, Infinity];
			expect(steps.map(scrollTo)).toEqual([
				"cost",
				"cost",
				"tasks",
				"tasks",
				"ranked",
				"ranked",
				"ranked",
			]);
		});

		it("lands on the last section after a jump straight down over one", () => {
			expect(scrollTo(1300)).toBe("ranked");
		});

		it("puts the reading line at 40% of the window, not of the scroller", () => {
			const tasks = SECTIONS[1].offset;
			const justBelow = world.scrollFor(tasks, READING_LINE_PX + 1);
			const justAbove = world.scrollFor(tasks, READING_LINE_PX - 1);
			expect([scrollTo(justBelow), scrollTo(justAbove)]).toEqual([
				"cost",
				"tasks",
			]);
		});
	},
);

describe.each<Layout>(["page", "scroller"])(
	"observeSections after a jump back in the %s",
	(layout) => {
		const { scrollTo } = useTrackedWorld(layout);

		it.each([
			{
				jump: "straight up over a middle one",
				from: [500, 700, 1300],
				to: 0,
				expected: "cost",
			},
			{
				jump: "from the end to the top",
				from: [500, 1300, Infinity],
				to: 0,
				expected: "cost",
			},
			{
				jump: "from the end up to it",
				from: [500, 1300, Infinity],
				to: 500,
				expected: "tasks",
			},
		])("lands on $expected after a jump $jump", ({ from, to, expected }) => {
			for (const y of from) scrollTo(y);
			expect(scrollTo(to)).toBe(expected);
		});
	},
);

describe("observeAcrossResizes when the window crosses the scroller breakpoint", () => {
	const world = buildWorld("scroller");
	let stop: (() => void) | undefined;

	/** Tracks the sections in a stubbed browser until the test ends. */
	function track() {
		const browser = stubBrowser(world);
		const tracker = Effect.runSync(
			observeAcrossResizes(ids, vi.fn<() => void>()),
		);
		stop = tracker.stop;
		browser.deliver();
		return { browser, tracker };
	}

	afterEach(() => {
		stop?.();
		vi.unstubAllGlobals();
	});

	it("keeps the reading line right after the page stops scrolling in the scroller", () => {
		const { browser, tracker } = track();

		world.setLayout("page");
		browser.resize();
		browser.deliver();
		for (const [y, expected] of [
			[0, "cost"],
			[1300, "ranked"],
			[500, "tasks"],
		] as const) {
			world.setScroll(y);
			browser.deliver();
			expect(sectionInView(ids, tracker.seen)).toBe(expected);
		}
	});

	it("does not remake its observers while a resize leaves them current", () => {
		world.setLayout("scroller");
		const { browser } = track();
		const before = vi.fn<() => void>();
		vi.stubGlobal("IntersectionObserver", before);
		browser.resize();
		expect(before).not.toHaveBeenCalled();
	});
});

describe("observeSections without the end marker", () => {
	const world = buildWorld("page");

	afterEach(() => vi.unstubAllGlobals());

	it("throws when sections are rendered but the marker is not", () => {
		stubBrowser(world);
		world.elements.delete(SCROLL_END_ID);
		expect(
			Effect.runSync(Effect.flip(observeSections(ids, vi.fn<() => void>()))),
		).toMatchObject({
			_tag: "MissingScrollEnd",
			message: `#${SCROLL_END_ID} is not rendered`,
		});
	});

	it("tracks nothing, without throwing, when no section is rendered", () => {
		stubBrowser(world);
		world.elements.clear();
		const tracker = Effect.runSync(observeSections(ids, vi.fn<() => void>()));
		expect(sectionInView(ids, tracker.seen)).toBeUndefined();
		tracker.stop();
	});
});
