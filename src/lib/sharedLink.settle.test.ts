// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { createElement, useEffect } from "react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { useSettleLinkedView } from "./sharedLink";

/** During hydration the first effect sees the router's server snapshot. */
function mountLinkedView(settle: () => void, beforeHydration: () => void) {
	function LinkedView() {
		useSettleLinkedView(settle);
		useEffect(beforeHydration, []);
		return null;
	}
	const element = createElement(LinkedView);
	const view = render(element, { hydrate: true });
	return { ...view, rerender: () => view.rerender(createElement(LinkedView)) };
}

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

/** A hidden page and its frames, fresh for each test. */
function setupHiddenPage() {
	let frames: ReturnType<typeof buildFrames>;
	const dataset = document.documentElement.dataset;

	beforeEach(() => {
		frames = buildFrames();
		dataset.viewPending = "";
	});

	afterEach(() => {
		cleanup();

		delete dataset.viewPending;
		vi.unstubAllGlobals();
	});

	function nextFrames(count: number) {
		for (let i = 0; i < count; i++) frames.nextFrame();
	}
	return { dataset, nextFrames };
}

describe("useSettleLinkedView", () => {
	const { dataset, nextFrames } = setupHiddenPage();

	/** After `count` more frames, nothing has settled and the page is hidden. */
	function expectStillPending(settle: () => void, count: number) {
		nextFrames(count);
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);
	}

	/** It settled while the page was still hidden, and the page now shows. */
	function expectRevealed(settle: () => boolean) {
		expect(settle).toHaveReturnedWith(true);
		expect("viewPending" in dataset).toBe(false);
	}

	it("settles once two frames after hydration, before revealing the page", () => {
		const settle = vi.fn<() => boolean>(() => "viewPending" in dataset);
		const { rerender } = mountLinkedView(settle, () =>
			expectStillPending(settle, 2),
		);
		expectStillPending(settle, 1);
		nextFrames(1);
		expectRevealed(settle);

		rerender();
		nextFrames(2);
		expect(settle).toHaveBeenCalledTimes(1);
	});

	it("neither settles nor shows a page that unmounts first", () => {
		const settle = vi.fn<() => void>();
		const { unmount } = mountLinkedView(settle, () =>
			expectStillPending(settle, 2),
		);
		nextFrames(1);
		unmount();
		nextFrames(1);
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);
	});
});
