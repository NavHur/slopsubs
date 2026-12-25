// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { useState } from "react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import {
	buildSectionsPage,
	expireJump,
	type Id,
	key,
	motionPreference,
	SECTIONS,
	send,
	wheel,
} from "./fakeSectionsPage";
import { useSectionNav } from "./useSectionNav";

const ids = SECTIONS.map((s) => s.id);
const idsAndGhost = [...ids, "ghost"];

/** A fresh page for each test, and the hook mounted on it. */
function setupSectionsPage() {
	let page: ReturnType<typeof buildSectionsPage>;
	const onChange = vi.fn<(id: Id | undefined) => void>();

	beforeEach(() => {
		vi.useFakeTimers();
		onChange.mockClear();
		page = buildSectionsPage();
	});

	afterEach(() => {
		cleanup();
		document.body.replaceChildren();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	function mount(current: Id | undefined) {
		// `current` follows each report, as it follows the URL in the app.
		const { result, unmount } = renderHook(() => {
			const [linked, setLinked] = useState(current);
			return useSectionNav(ids, linked, (id) => {
				setLinked(id);
				onChange(id);
			});
		});
		const nav = {
			active: () => result.current.active,
			scrollTo: (id: Id) => act(() => result.current.scrollTo(id)),
			jumpToLinked: () => act(() => result.current.jumpToLinked()),
		};
		return { ...nav, unmount };
	}
	return { onChange, mount, browser: () => page };
}

describe("useSectionNav reporting on load", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it("reports the first section when returning from another section", () => {
		const nav = mount("ranked");
		nav.scrollTo("cost");
		expect(onChange).toHaveBeenCalledWith("cost");
	});

	it("leaves the URL alone on load until the reader scrolls", () => {
		const nav = mount(undefined);
		expect(nav.active()).toBe("cost");
		browser().scrollTo(500);
		expect(onChange).not.toHaveBeenCalled();

		browser().fireScroll();
		expect(onChange).toHaveBeenCalledExactlyOnceWith("tasks");
	});
});

describe("useSectionNav and the linked section", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it("waits for the page to settle before jumping to the linked section", () => {
		const nav = mount("ranked");
		const ranked = browser().section("ranked");
		expect(ranked.scrollIntoView).not.toHaveBeenCalled();

		nav.jumpToLinked();
		expect(ranked.scrollIntoView).toHaveBeenCalledOnce();
		expect(onChange).not.toHaveBeenCalled();
	});

	it("keeps the reader's scroll selection when the linked view settles", () => {
		const nav = mount("ranked");
		browser().scrollTo(500);
		browser().fireScroll();
		nav.jumpToLinked();
		expect(onChange).toHaveBeenCalledExactlyOnceWith("tasks");
		expect(browser().section("ranked").scrollIntoView).not.toHaveBeenCalled();
	});
});

describe("useSectionNav after the linked jump", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it("jumps to the linked section only once", () => {
		const nav = mount("ranked");
		nav.jumpToLinked();
		nav.jumpToLinked();
		expect(browser().section("ranked").scrollIntoView).toHaveBeenCalledOnce();
	});

	it("ignores the linked jump's scroll like any other jump", () => {
		const nav = mount("ranked");
		nav.jumpToLinked();
		browser().fireScroll();
		browser().scrollTo(1100);
		expect(onChange).not.toHaveBeenCalled();

		vi.advanceTimersByTime(1000);
		browser().scrollTo(0);
		expect(onChange).toHaveBeenCalledExactlyOnceWith("cost");
	});

	it("keeps the reader's selection when the initial link settles later", () => {
		const nav = mount("ranked");
		nav.scrollTo("tasks");
		nav.jumpToLinked();
		expect(browser().section("tasks").scrollIntoView).toHaveBeenCalledTimes(1);
		expect(browser().section("ranked").scrollIntoView).not.toHaveBeenCalled();
		expect(onChange).toHaveBeenCalledExactlyOnceWith("tasks");
	});

	it("has no linked jump without a linked section", () => {
		const nav = mount(undefined);
		nav.jumpToLinked();
		for (const id of ids)
			expect(browser().section(id).scrollIntoView).not.toHaveBeenCalled();
	});
});

describe("useSectionNav reporting crossings", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it("reports a section once while the reader stays inside it", () => {
		mount(undefined);
		browser().scrollTo(1300);
		browser().fireScroll();
		expect(onChange).toHaveBeenCalledExactlyOnceWith("ranked");

		browser().scrollTo(1601);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("reports nothing once the page unmounts", () => {
		const nav = mount(undefined);
		browser().scrollTo(500);
		browser().fireScroll();
		expect(onChange).toHaveBeenCalledExactlyOnceWith("tasks");

		nav.unmount();
		browser().scrollTo(1300);
		browser().fireScroll();
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it("drops the first-scroll listener when the page unmounts before any scroll", () => {
		const nav = mount(undefined);
		browser().scrollTo(500);

		nav.unmount();
		browser().fireScroll();
		expect(onChange).not.toHaveBeenCalled();
	});
});

describe("useSectionNav jumping to a section", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it("ignores what the observers see while a jump to a section runs", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		expect(onChange).toHaveBeenCalledExactlyOnceWith("ranked");

		browser().scrollTo(500);
		browser().scrollTo(1100);
		expect(onChange).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(1000);
		browser().scrollTo(500);
		expect(onChange).toHaveBeenCalledTimes(2);
	});
});

describe("useSectionNav when the reader scrolls during a jump", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it.each([
		["Home", () => key("Home")],
		["the wheel", wheel],
		["a swipe", () => new Event("touchmove", { bubbles: true })],
	])("follows %s back to the section it leaves the reader in", (_, input) => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		browser().scrollTo(500);

		send(input());
		browser().scrollTo(0);
		expect(nav.active()).toBe("cost");
		expect(onChange).toHaveBeenLastCalledWith("cost");
	});

	it("reports the section a stopped jump had already reached", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		browser().scrollTo(500);

		send(wheel());
		expect(nav.active()).toBe("tasks");
		expect(onChange).toHaveBeenLastCalledWith("tasks");
	});

	it("keeps the jump's section for a key that does not scroll", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		send(key("Tab"));
		browser().scrollTo(500);
		expect(nav.active()).toBe("ranked");
	});
});

describe("useSectionNav when a jump outlasts other input", () => {
	const { mount, browser } = setupSectionsPage();

	it.each([
		["the wheel", wheel],
		["an arrow key", () => key("ArrowDown")],
	])("keeps the jump's section when a widget takes %s", (_, input) => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		const widget = browser().section("tasks");
		widget.addEventListener("wheel", (event) => event.preventDefault());
		widget.addEventListener("keydown", (event) => event.preventDefault());

		send(input(), widget);
		browser().scrollTo(500);
		expect(nav.active()).toBe("ranked");
	});

	it("keeps the jump's section for a wheel over a sidebar split off mid-jump", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		const { main, aside } = browser().splitColumns();
		send(new Event("resize"), window);

		send(wheel(), aside);
		browser().scrollTo(500);
		expect(nav.active()).toBe("ranked");

		send(wheel(), main);
		expect(nav.active()).toBe("tasks");
	});
});

describe("useSectionNav when a jump's second runs out", () => {
	const { mount, onChange, browser } = setupSectionsPage();

	it("follows a reader who scrolled away with no wheel, touch or key", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("ranked");
		browser().scrollTo(1100);
		browser().scrollTo(0);

		expireJump();
		expect(nav.active()).toBe("cost");
		expect(onChange).toHaveBeenLastCalledWith("cost");
	});

	it("keeps a short section the jump landed on", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("tasks");
		browser().scrollTo(800);

		expireJump();
		expect(nav.active()).toBe("tasks");
		expect(onChange).toHaveBeenCalledExactlyOnceWith("tasks");
	});

	it("keeps a section the page ran out before reaching", () => {
		const nav = mount(undefined);
		browser().fireScroll();
		nav.scrollTo("tasks");
		// The page ends with the section still 200px below the top.
		const tasks = browser().section("tasks");
		vi.spyOn(tasks, "getBoundingClientRect").mockReturnValue(
			new DOMRect(0, 200, 0, 300),
		);
		browser().scrollTo(1601);

		expireJump();
		expect(nav.active()).toBe("tasks");
	});
});

describe("useSectionNav revealing a section", () => {
	const { mount, browser } = setupSectionsPage();

	it("scrolls to the section and focuses its heading without scrolling again", () => {
		const nav = mount(undefined);
		nav.scrollTo("tasks");

		const tasks = browser().section("tasks");
		expect(tasks.scrollIntoView).toHaveBeenCalledExactlyOnceWith({
			behavior: "auto",
		});
		expect(tasks.heading.focus).toHaveBeenCalledExactlyOnceWith({
			preventScroll: true,
		});
		expect(browser().section("cost").scrollIntoView).not.toHaveBeenCalled();
	});

	it("scrolls smoothly unless the reader prefers reduced motion", () => {
		vi.stubGlobal("matchMedia", motionPreference(false));
		const nav = mount(undefined);
		nav.scrollTo("ranked");

		expect(browser().section("ranked").scrollIntoView).toHaveBeenCalledWith({
			behavior: "smooth",
		});
	});

	it("starts no jump for a section that is not rendered", () => {
		const unselected = vi.fn<(id: string) => void>();
		const { result } = renderHook(() =>
			useSectionNav(idsAndGhost, undefined, unselected),
		);
		browser().fireScroll();
		act(() => result.current.scrollTo("ghost"));
		expect(unselected).not.toHaveBeenCalled();

		browser().scrollTo(500);
		expect(unselected).toHaveBeenCalledExactlyOnceWith("tasks");
	});
});
