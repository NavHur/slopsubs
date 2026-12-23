// Profiles the home page's re-renders and scroll cost on the built site; see
// README, "Profiling The Home Page". Run: node scripts/profile-page.ts

import { parseArgs } from "node:util";
import { Console, Effect, Schema, Struct } from "effect";
import type { Browser, Page } from "playwright-core";
import { commandOptions } from "./effects/arguments.ts";
import {
	browserOperation,
	browserRead,
	launchBrowser,
	siteOrigin,
} from "./effects/browser.ts";
import { TextFiles } from "./effects/files.ts";
import { countedProbe, type ProbeStats, uncountedProbe } from "./page-probe.ts";
import {
	openPage,
	pointAtGutter,
	settle,
	VIEWPORTS,
	type ViewportName,
} from "./page-session.ts";
import { summarize } from "./profile-report.ts";
import { CPU_SLOWDOWN, scrollTimings } from "./scroll-timing.ts";
import { stepUntil } from "./step-until.ts";

const WHEEL_STEP_PX = 120;
/** Stops a pass that never reaches the end. */
const MAX_STEPS = 200;
/** Points hovered per chart. */
const HOVERS_PER_CHART = 12;
/** Outlasts the nav's jump window, after which the spy reports again. */
const JUMP_SETTLE_MS = 1300;
const CHARTS = ["cost-vs-score", "tasks-per-week", "ranked-cost"] as const;

/** Where the page stands after one wheel step. */
type Step = { scrollTop: number; active: string; chartParam: string | null };

type ScrollPass = { steps: Step[]; wheel: number[]; probe: ProbeStats };

const resetProbe = Effect.fnUntraced(function* (page: Page) {
	return yield* browserOperation("resetProbe", () =>
		page.evaluate(() => {
			if (!window.renderProbe) throw new Error("No render probe to reset");
			window.renderProbe.reset();
		}),
	);
});

const ProbeStatsWire = Schema.Struct({
	commits: Schema.Int,
	renders: Schema.Record(Schema.String, Schema.Int),
	scrollEvents: Schema.Int,
	rectReads: Schema.Int,
	styleReads: Schema.Int,
});
const StepWire = Schema.Struct({
	scrollTop: Schema.Finite,
	active: Schema.String,
	atEnd: Schema.Boolean,
	chartParam: Schema.NullOr(Schema.String),
});
const PointCentresWire = Schema.Array(
	Schema.Struct({ x: Schema.Finite, y: Schema.Finite }),
);

const readProbe = Effect.fnUntraced(function* (page: Page) {
	return yield* browserRead(ProbeStatsWire, "Read probe", () =>
		page.evaluate(() => structuredClone(window.renderProbe?.stats)),
	);
});

/** The scroll position, the section the nav marks, and the URL's chart. */
const readStep = Effect.fnUntraced(function* (page: Page) {
	return yield* browserRead(StepWire, "Read step", () =>
		page.evaluate(() => {
			// No getComputedStyle here: the probe counts the page's own calls.
			const main = document.querySelector("main");
			const scroller =
				main && main.scrollHeight > main.clientHeight
					? main
					: (document.scrollingElement ?? document.documentElement);
			const { scrollTop, scrollHeight, clientHeight } = scroller;
			return {
				scrollTop: Math.round(scrollTop),
				atEnd: scrollHeight - scrollTop - clientHeight <= 1,
				active:
					document.querySelector('[aria-current="location"]')?.textContent ??
					"",
				chartParam: new URL(location.href).searchParams.get("chart"),
			};
		}),
	);
});

/** Wheels in one direction until `done` says the page has reached its end. */
const wheelUntil = Effect.fnUntraced(function* (
	page: Page,
	viewport: ViewportName,
	direction: 1 | -1,
	done: (step: Step & { atEnd: boolean }) => boolean,
) {
	const delta = direction * WHEEL_STEP_PX;
	const reached = yield* stepUntil(
		() =>
			Effect.gen(function* () {
				yield* browserOperation("Wheel", () => page.mouse.wheel(0, delta));
				yield* settle(page);
				return yield* readStep(page);
			}),
		done,
		MAX_STEPS,
		`${viewport} wheel pass to the ${direction === 1 ? "end" : "top"}`,
	);
	const steps = reached.map(({ scrollTop, active, chartParam }): Step => ({
		scrollTop,
		active,
		chartParam,
	}));
	return { steps, wheel: steps.map(() => delta) };
});

/**
 * Wheels from the top to the end and back, recording each step and the wheel
 * deltas that made the pass.
 */
const wheelPass = Effect.fnUntraced(function* (
	page: Page,
	viewport: ViewportName,
) {
	yield* pointAtGutter(page, viewport);
	const down = yield* wheelUntil(page, viewport, 1, (step) => step.atEnd);
	const up = yield* wheelUntil(
		page,
		viewport,
		-1,
		(step) => step.scrollTop === 0,
	);
	return {
		steps: [...down.steps, ...up.steps],
		wheel: [...down.wheel, ...up.wheel],
	};
});

const countedScroll = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
) {
	const page = yield* openPage(browser, origin, viewport, countedProbe);
	yield* resetProbe(page);
	const { steps, wheel } = yield* wheelPass(page, viewport);
	const probe = yield* readProbe(page);

	return { steps, wheel, probe };
}, Effect.scoped);

/** Centres of the chart's first points that sit inside the viewport. */
const pointCentres = Effect.fnUntraced(function* (page: Page, chart: string) {
	return yield* browserRead(PointCentresWire, "Read point centres", () =>
		page.evaluate(
			({ id, limit }) =>
				[...document.querySelectorAll(`#${id} svg [role="button"]`)]
					.map((point) => point.getBoundingClientRect())
					.filter((r) => r.top > 120 && r.bottom < innerHeight)
					.slice(0, limit)
					.map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })),
			{ id: chart, limit: HOVERS_PER_CHART },
		),
	);
});

/** Moves the pointer off every chart. */
function pointerAway(page: Page) {
	return browserOperation("move", () => page.mouse.move(6, 600));
}

const visitPoints = Effect.fnUntraced(function* (
	page: Page,
	centres: readonly { x: number; y: number }[],
) {
	for (const { x, y } of centres) {
		yield* browserOperation("move", () => page.mouse.move(x, y));
		yield* settle(page);
	}
});

/** One chart's renders while the pointer visits its points and leaves. */
const hoverChart = Effect.fnUntraced(function* (page: Page, chart: string) {
	yield* browserOperation("evaluate", () =>
		page.locator(`#${chart}`).evaluate((el) => el.scrollIntoView()),
	);
	yield* settle(page, 300);
	const centres = yield* pointCentres(page, chart);
	yield* pointerAway(page);
	yield* resetProbe(page);
	yield* visitPoints(page, centres);
	yield* pointerAway(page);
	yield* settle(page);
	return { hovered: centres.length, ...(yield* readProbe(page)) };
});

/** Renders while the pointer visits each chart's points and leaves. */
const countedHover = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
) {
	const page = yield* openPage(browser, origin, "desktop", countedProbe);
	const result: Record<string, ProbeStats & { hovered: number }> = {};
	for (const chart of CHARTS) {
		result[chart] = yield* hoverChart(page, chart);
	}

	return result;
}, Effect.scoped);

/** Where the nav and URL stand once a jump has settled. */
const landed = Effect.fnUntraced(function* (page: Page) {
	yield* settle(page, JUMP_SETTLE_MS);
	const { atEnd: _, ...step } = yield* readStep(page);
	return step;
});

const clickJumps = Effect.fnUntraced(function* (page: Page) {
	const result: Record<string, Step> = {};
	const nav = page.getByRole("navigation", { name: "Charts" });
	for (const label of ["Cost per task", "Tasks per week", "Cost vs score"]) {
		yield* browserOperation("click", () =>
			nav.getByRole("link", { name: label }).click(),
		);
		result[`click ${label}`] = yield* landed(page);
	}
	return result;
});

/** Where the nav and URL land after each link click, and after a deep link. */
const navJumps = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
) {
	const page = yield* openPage(browser, origin, "desktop", uncountedProbe);
	const result = yield* clickJumps(page);
	yield* browserOperation("goto", () =>
		page.goto(`${origin}?chart=ranked-cost`, { waitUntil: "networkidle" }),
	);
	result["open ?chart=ranked-cost"] = yield* landed(page);

	return result;
}, Effect.scoped);

/** Section changes in a pass: steps where the marked section differs. */
function sectionChanges(steps: readonly Step[]) {
	return steps.filter((s, i) => i > 0 && s.active !== steps[i - 1].active)
		.length;
}

/** One viewport's counted and timed scroll passes, printed as they land. */
const profileScroll = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
) {
	const counted: ScrollPass = yield* countedScroll(browser, origin, viewport);
	const timed = yield* scrollTimings(browser, origin, viewport, counted.wheel);
	yield* summarize(`scroll, ${viewport}`, counted.probe, {
		steps: counted.steps.length,
		sectionChanges: sectionChanges(counted.steps),
	});
	yield* Console.log(`  timed at ${CPU_SLOWDOWN}x slowdown:`, timed);
	return [`scroll-${viewport}`, { ...counted, timed }] as const;
});

const profile = Effect.fnUntraced(function* (browser: Browser, origin: string) {
	const scrolls = yield* Effect.forEach(Struct.keys(VIEWPORTS), (viewport) =>
		profileScroll(browser, origin, viewport),
	);
	const jumps = yield* navJumps(browser, origin);
	yield* Console.log("\nnav jumps", jumps);
	const hover = yield* countedHover(browser, origin);
	for (const [chart, probe] of Object.entries(hover)) {
		yield* summarize(`hover, ${chart}`, probe, { hovered: probe.hovered });
	}
	return { ...Object.fromEntries(scrolls), jumps, hover };
});

const main = Effect.gen(function* () {
	const values = yield* commandOptions(
		Schema.Struct({ out: Schema.optional(Schema.NonEmptyString) }),
		() => parseArgs({ options: { out: { type: "string" } } }).values,
	);
	const files = yield* TextFiles;
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser({
		args: ["--disable-smooth-scrolling"],
	});
	const report = yield* profile(browser, origin);
	if (values.out)
		yield* files.write(values.out, JSON.stringify(report, null, "\t"));
});
await Effect.runPromise(
	Effect.scoped(main).pipe(Effect.provide(TextFiles.layer)),
);
