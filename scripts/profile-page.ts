// Profiles dragging the week and reading each chart's points on the built
// site; see docs/browser-checks.md. Run: node scripts/profile-page.ts

import { parseArgs } from "node:util";
import { Console, Effect, Schema, Struct } from "effect";
import type { Browser, Page } from "playwright-core";
import { PINNABLE_CHARTS } from "../src/lib/pinnable-charts.ts";
import {
	CPU_SLOWDOWN,
	DRAG_STEPS,
	dragSlider,
	dragTimings,
	sliderBox,
} from "./drag-timing.ts";
import { commandOptions } from "./effects/arguments.ts";
import {
	browserOperation,
	browserRead,
	launchBrowser,
	siteOrigin,
} from "./effects/browser.ts";
import { TextFiles } from "./effects/files.ts";
import { countedProbe } from "./page-probe.ts";
import {
	openPage,
	settle,
	VIEWPORTS,
	type ViewportName,
} from "./page-session.ts";
import { summarize } from "./profile-report.ts";

/** Points hovered per chart. */
const HOVERS_PER_CHART = 12;
/** Two plans to compare whatever the week, so that a drag leaves the charts
 * nothing to draw. */
const FIXED_PLANS = '?plans=["claude-pro","chatgpt-plus"]&families=auto';
/** Outlasts the wait before the page writes a changed week to its URL. */
const URL_WRITE_MS = 400;

type Chart = (typeof PINNABLE_CHARTS)[number];

const ProbeStatsWire = Schema.Struct({
	commits: Schema.Int,
	renders: Schema.Record(Schema.String, Schema.Int),
	rectReads: Schema.Int,
	styleReads: Schema.Int,
});
const PointCentresWire = Schema.Array(
	Schema.Struct({ x: Schema.Finite, y: Schema.Finite }),
);

function resetProbe(page: Page) {
	return browserOperation("resetProbe", () =>
		page.evaluate(() => {
			if (!window.renderProbe) throw new Error("No render probe to reset");
			window.renderProbe.reset();
		}),
	);
}

function readProbe(page: Page) {
	return browserRead(ProbeStatsWire, "Read probe", () =>
		page.evaluate(() => structuredClone(window.renderProbe?.stats)),
	);
}

/** Renders and layout reads while the week's slider is dragged. */
const countedDrag = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
) {
	const page = yield* openPage(browser, {
		url: origin + FIXED_PLANS,
		viewport,
		probe: countedProbe,
	});
	const slider = yield* sliderBox(page);
	yield* resetProbe(page);
	yield* dragSlider(page, slider, () => settle(page));
	yield* settle(page, URL_WRITE_MS);
	return yield* readProbe(page);
}, Effect.scoped);

/** Centres of the open chart's first points that sit inside the viewport. */
function pointCentres(page: Page) {
	return browserRead(PointCentresWire, "Read point centres", () =>
		page.evaluate(
			(limit) =>
				[...document.querySelectorAll('#charts svg [role="button"]')]
					.map((point) => point.getBoundingClientRect())
					.filter((r) => r.top > 0 && r.bottom < innerHeight)
					.slice(0, limit)
					.map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })),
			HOVERS_PER_CHART,
		),
	);
}

/** Moves the pointer to the left gutter, off every chart. */
function pointerAway(page: Page) {
	return browserOperation("move", () => page.mouse.move(6, 600));
}

/** One chart's renders while the pointer visits its points and leaves. */
const countedHover = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	chart: Chart,
) {
	const page = yield* openPage(browser, {
		url: `${origin}?chart=${chart}`,
		viewport: "desktop",
		probe: countedProbe,
	});
	const centres = yield* pointCentres(page);
	yield* pointerAway(page);
	yield* resetProbe(page);
	for (const { x, y } of centres) {
		yield* browserOperation("move", () => page.mouse.move(x, y));
		yield* settle(page);
	}
	yield* pointerAway(page);
	yield* settle(page);
	return { hovered: centres.length, ...(yield* readProbe(page)) };
}, Effect.scoped);

/** One viewport's counted and timed drags, printed as they land. */
const profileDrag = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
) {
	const probe = yield* countedDrag(browser, origin, viewport);
	const timed = yield* dragTimings(browser, origin, viewport);
	yield* summarize(`drag, ${viewport}`, probe, { steps: DRAG_STEPS });
	yield* Console.log(`  timed at ${CPU_SLOWDOWN}x slowdown:`, timed);
	return [viewport, { probe, timed }] as const;
});

const profileHover = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	chart: Chart,
) {
	const probe = yield* countedHover(browser, origin, chart);
	yield* summarize(`hover, ${chart}`, probe, { hovered: probe.hovered });
	return [chart, probe] as const;
});

const main = Effect.gen(function* () {
	const values = yield* commandOptions(
		Schema.Struct({ out: Schema.optional(Schema.NonEmptyString) }),
		() => parseArgs({ options: { out: { type: "string" } } }).values,
	);
	const files = yield* TextFiles;
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser();
	const drag = yield* Effect.forEach(Struct.keys(VIEWPORTS), (viewport) =>
		profileDrag(browser, origin, viewport),
	);
	// These only count, so running together can't skew them as it would a timing.
	const hover = yield* Effect.forEach(
		PINNABLE_CHARTS,
		(chart) => profileHover(browser, origin, chart),
		{ concurrency: PINNABLE_CHARTS.length },
	);
	const report = {
		drag: Object.fromEntries(drag),
		hover: Object.fromEntries(hover),
	};
	if (values.out)
		yield* files.write(values.out, JSON.stringify(report, null, "\t"));
});
await Effect.runPromise(
	Effect.scoped(main).pipe(Effect.provide(TextFiles.layer)),
);
