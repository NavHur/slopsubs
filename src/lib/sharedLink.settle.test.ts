// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { useSettleLinkedView } from "./sharedLink";

let hydrated = false;
vi.mock("@tanstack/react-router", () => ({
	useHydrated: () => hydrated,
}));

/** Frames the page has asked for, run one at a time by `nextFrame`. */
function buildFrames() {
	let queued = new Map<number, () => void>();
	let nextId = 1;
	vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
		queued.set(nextId, callback);
		return nextId++;
	});
	vi.stubGlobal("cancelAnimationFrame", (id: number) => queued.delete(id));
	return {
		nextFrame: () => {
			const due = queued;
			queued = new Map();
			for (const callback of due.values()) callback();
		},
	};
}

describe("useSettleLinkedView", () => {
	let frames: ReturnType<typeof buildFrames>;
	const dataset = document.documentElement.dataset;

	beforeEach(() => {
		frames = buildFrames();
		dataset.viewPending = "";
	});

	afterEach(() => {
		cleanup();
		delete dataset.viewPending;
		hydrated = false;
		vi.unstubAllGlobals();
	});

	it("settles once two frames after hydration, before revealing the page", () => {
		const settle = vi.fn(() => "viewPending" in dataset);
		const { rerender } = renderHook(() => useSettleLinkedView(settle));
		frames.nextFrame();
		frames.nextFrame();
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);

		hydrated = true;
		rerender();
		frames.nextFrame();
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);
		frames.nextFrame();
		expect(settle).toHaveReturnedWith(true);
		expect("viewPending" in dataset).toBe(false);

		rerender();
		frames.nextFrame();
		frames.nextFrame();
		expect(settle).toHaveBeenCalledTimes(1);
	});

	it("neither settles nor shows a page that unmounts first", () => {
		hydrated = true;
		const settle = vi.fn();
		const { unmount } = renderHook(() => useSettleLinkedView(settle));
		frames.nextFrame();
		unmount();
		frames.nextFrame();
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);
	});
});
