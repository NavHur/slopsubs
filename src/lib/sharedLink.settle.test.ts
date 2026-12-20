import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { useSettleLinkedView } from "./sharedLink";

// No DOM environment is installed, so the hook runs against a minimal React
// that mounts once and runs its effects, and a hydration flag the test sets.
const react = vi.hoisted(() => ({
	hydrated: false,
	cleanups: [] as Array<() => void>,
}));

vi.mock("@tanstack/react-router", () => ({
	useHydrated: () => react.hydrated,
}));

vi.mock("react", () => ({
	useEffectEvent: <F>(fn: F) => fn,
	useEffect: (effect: () => void | (() => void)) => {
		const cleanup = effect();
		if (cleanup) react.cleanups.push(cleanup);
	},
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
	let dataset: Record<string, string>;

	beforeEach(() => {
		frames = buildFrames();
		dataset = { viewPending: "" };
		vi.stubGlobal("document", { documentElement: { dataset } });
	});

	afterEach(() => {
		for (const cleanup of react.cleanups) cleanup();
		react.cleanups.length = 0;
		react.hydrated = false;
		vi.unstubAllGlobals();
	});

	it("keeps the prerender hidden and unsettled until the link's view renders", () => {
		const settle = vi.fn();
		useSettleLinkedView(settle);
		frames.nextFrame();
		frames.nextFrame();
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);
	});

	it("settles two frames after the link's view renders, then shows it", () => {
		react.hydrated = true;
		const pendingWhenSettled: boolean[] = [];
		useSettleLinkedView(() =>
			pendingWhenSettled.push("viewPending" in dataset),
		);

		frames.nextFrame();
		expect(pendingWhenSettled).toEqual([]);
		expect("viewPending" in dataset).toBe(true);

		frames.nextFrame();
		expect(pendingWhenSettled).toEqual([true]);
		expect("viewPending" in dataset).toBe(false);
	});

	it("neither settles nor shows a page that unmounts first", () => {
		react.hydrated = true;
		const settle = vi.fn();
		useSettleLinkedView(settle);
		frames.nextFrame();
		for (const cleanup of react.cleanups) cleanup();
		react.cleanups.length = 0;

		frames.nextFrame();
		expect(settle).not.toHaveBeenCalled();
		expect("viewPending" in dataset).toBe(true);
	});
});
