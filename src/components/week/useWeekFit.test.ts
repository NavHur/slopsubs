// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { type FitSearch, OPENING_FIT } from "#/lib/fit";
import { useSettledText } from "./useSettledText";
import { useWeekFit, type WeekPatch } from "./useWeekFit";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

function wait(ms: number) {
	act(() => {
		vi.advanceTimersByTime(ms);
	});
}

/** The week on screen for a link's `fit`, which the test can replace. */
function mount(linked: FitSearch | undefined) {
	const write = vi.fn<(patch: WeekPatch) => void>();
	const hook = renderHook((fit) => useWeekFit(fit, write), {
		initialProps: linked,
	});
	return { ...hook, write };
}

it("opens on the example week and writes nothing until it changes", () => {
	const { result, write } = mount(undefined);
	wait(1000);
	expect(result.current.fit).toEqual(OPENING_FIT);
	expect(write).not.toHaveBeenCalled();
});

it("shows every change at once, and writes only where they rest", () => {
	const { result, write } = mount({ amount: 100 });
	for (const amount of [200, 300, 400]) {
		act(() => result.current.change({ amount }));
		expect(result.current.fit).toEqual({ amount });
		wait(100);
	}
	expect(write).not.toHaveBeenCalled();
	wait(200);
	expect(write).toHaveBeenCalledExactlyOnceWith({ fit: { amount: 400 } });
});

it.each(["pointerdown", "focusin"])(
	"writes a change at the next %s, which may be on a button that copies the link",
	(event) => {
		const { result, write } = mount({ amount: 100 });
		act(() => result.current.change({ amount: 400 }));
		act(() => {
			document.body.dispatchEvent(new Event(event, { bubbles: true }));
		});
		expect(write).toHaveBeenCalledExactlyOnceWith({ fit: { amount: 400 } });
		wait(1000);
		expect(write).toHaveBeenCalledOnce();
	},
);

it("keeps a written change on screen until the link carries it", () => {
	const { result, rerender, write } = mount({ amount: 100 });
	act(() => result.current.change({ amount: 400 }));
	wait(200);
	expect(result.current.fit).toEqual({ amount: 400 });
	rerender({ amount: 400 });
	expect(result.current.fit).toEqual({ amount: 400 });
	wait(1000);
	expect(write).toHaveBeenCalledOnce();
});

it("follows a new link, but not over a change still on its way to the URL", () => {
	const { result, rerender } = mount({ amount: 100 });
	rerender({ amount: 700 });
	expect(result.current.fit).toEqual({ amount: 700 });
	act(() => result.current.change({ amount: 400 }));
	rerender({ amount: 900 });
	expect(result.current.fit).toEqual({ amount: 400 });
});

it("changes the week and the benchmark in one write, at once", () => {
	const { result, write } = mount({ amount: 100 });
	act(() => result.current.changeWith("omniscience", { unit: "tasks" }));
	expect(write).toHaveBeenCalledExactlyOnceWith({
		fit: { amount: 100, unit: "tasks" },
		benchmark: "omniscience",
	});
	expect(result.current.fit).toEqual({ amount: 100 });
});

it("announces an answer only once it changes and holds still", () => {
	const { result, rerender } = renderHook(useSettledText, {
		initialProps: "Small covers it.",
	});
	wait(5000);
	expect(result.current).toBe("");
	rerender("Medium covers it.");
	wait(400);
	rerender("Large covers it.");
	wait(400);
	expect(result.current).toBe("");
	wait(400);
	expect(result.current).toBe("Large covers it.");
});
