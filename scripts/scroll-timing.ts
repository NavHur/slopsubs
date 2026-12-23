// Times a wheel pass on the built page with Chrome's CPU profiler, splitting
// script time into React's work and layout reads (see README, Profiling).

import { Effect, Schema, Struct } from "effect";
import type { Browser, Page } from "playwright-core";
import { requireValue } from "../src/lib/requireValue.ts";
import { BrowserCheckError, browserOperation } from "./effects/browser.ts";
import { uncountedProbe } from "./page-probe.ts";
import { openPage, pointAtGutter, type ViewportName } from "./page-session.ts";

export const CPU_SLOWDOWN = 4;
/** Timed passes per viewport; the report keeps each figure's median. */
const TIMED_RUNS = 5;
/** Time between wheel steps, long enough for a throttled commit. */
const STEP_MS = 150;
const SAMPLING_INTERVAL_US = 100;
/** Samples spent outside script. */
const NOT_SCRIPT = new Set(["(idle)", "(program)"]);
/**
 * Frames whose time, callees included, the report breaks out: React's render
 * and commit work, and the DOM calls that read layout, whoever makes them.
 * The build must be unminified for React's names to survive.
 */
const BUCKETS = {
	react: ["performWorkOnRoot"],
	layoutReads: ["getBoundingClientRect", "getComputedStyle"],
} as const;

/** The parts of a CDP Profiler.Profile the split reads. */
const ProfileSchema = Schema.Struct({
	nodes: Schema.Array(
		Schema.Struct({
			id: Schema.Int,
			callFrame: Schema.Struct({ functionName: Schema.String }),
			children: Schema.optional(Schema.Array(Schema.Int)),
		}),
	),
	samples: Schema.Array(Schema.Int),
	timeDeltas: Schema.Array(Schema.Finite),
});
type Profile = typeof ProfileSchema.Type;

type Split = { script: number } & Record<keyof typeof BUCKETS, number>;

/** Each node's function name and those of all its callers. */
function stacksOf(profile: Profile) {
	const parent = new Map<number, number>();
	for (const node of profile.nodes) {
		for (const child of node.children ?? []) parent.set(child, node.id);
	}
	const name = new Map(
		profile.nodes.map((n) => [n.id, n.callFrame.functionName]),
	);
	return (id: number) => {
		const names: string[] = [];
		for (
			let at: number | undefined = id;
			at !== undefined;
			at = parent.get(at)
		) {
			names.push(name.get(at) ?? "");
		}
		return names;
	};
}

/** The buckets whose frames appear in a stack. */
function bucketsIn(stack: readonly string[]) {
	return Struct.keys(BUCKETS).filter((bucket) =>
		BUCKETS[bucket].some((fn) => stack.includes(fn)),
	);
}

function totalsOf(profile: Profile) {
	const { samples, timeDeltas } = profile;
	const stackOf = stacksOf(profile);
	const totals: Split = { script: 0, react: 0, layoutReads: 0 };
	for (const [i, id] of samples.entries()) {
		// A sample lasts until the next one; the last has none.
		const ms = (timeDeltas[i + 1] ?? 0) / 1000;
		const stack = stackOf(id);
		if (NOT_SCRIPT.has(stack[0])) continue;
		totals.script += ms;
		for (const bucket of bucketsIn(stack)) totals[bucket] += ms;
	}
	return totals;
}

/** Milliseconds of script, and of each bucket, in a profile. */
export const split = Effect.fnUntraced(function* (
	raw: Partial<typeof ProfileSchema.Encoded>,
) {
	const profile = yield* Schema.decodeUnknownEffect(ProfileSchema)(raw);
	if (profile.timeDeltas.length < profile.samples.length)
		yield* new BrowserCheckError({
			message: "Chrome profile has fewer timeDeltas than samples",
		});
	return totalsOf(profile);
});

/** A throttled CDP session with the CPU profiler ready to start. */
const startProfiler = Effect.fnUntraced(function* (page: Page) {
	const cdp = yield* browserOperation("newCDPSession", () =>
		page.context().newCDPSession(page),
	);
	yield* browserOperation("send", () =>
		cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN }),
	);
	yield* browserOperation("send", () => cdp.send("Profiler.enable"));
	yield* browserOperation("send", () =>
		cdp.send("Profiler.setSamplingInterval", {
			interval: SAMPLING_INTERVAL_US,
		}),
	);
	return cdp;
});

const replayWheel = Effect.fnUntraced(function* (
	page: Page,
	wheel: readonly number[],
) {
	for (const delta of wheel) {
		yield* browserOperation("wheel", () => page.mouse.wheel(0, delta));
		yield* browserOperation("waitForTimeout", () =>
			page.waitForTimeout(STEP_MS),
		);
	}
});

/**
 * Profiles wheel deltas with layout reads and scroll events counted,
 * but render counting disabled. Steps
 * wait on the clock alone: evaluating script in the page would be profiled.
 */
const timedScroll = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
	wheel: readonly number[],
) {
	const page = yield* openPage(browser, origin, viewport, uncountedProbe);
	const cdp = yield* startProfiler(page);
	yield* pointAtGutter(page, viewport);
	yield* browserOperation("send", () => cdp.send("Profiler.start"));
	yield* replayWheel(page, wheel);
	const { profile } = yield* browserOperation("send", () =>
		cdp.send("Profiler.stop"),
	);

	return yield* split(profile);
}, Effect.scoped);

function median(values: readonly number[]) {
	const sorted = values.toSorted((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

/** Each figure's median over TIMED_RUNS fresh pages, and every run's value. */
export const scrollTimings = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
	wheel: readonly number[],
) {
	const runs: Split[] = [];
	for (let i = 0; i < TIMED_RUNS; i++) {
		runs.push(yield* timedScroll(browser, origin, viewport, wheel));
	}
	const names = Struct.keys(requireValue(runs[0], "first timed run"));
	return Object.fromEntries(
		names.map((name) => {
			const values = runs.map((run) => Math.round(run[name]));
			return [name, { medianMs: median(values), runsMs: values }];
		}),
	);
});
