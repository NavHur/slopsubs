// Checks the built page before and after a refactor. Record a baseline first;
// rerun with --compare against it to check screenshots as well as interactions.
import { parseArgs } from "node:util";
import { Console, Effect, Schema } from "effect";
import type { Browser, Page } from "playwright-core";
import { commandOptions } from "./effects/arguments.ts";
import {
	browserOperation,
	browserRead,
	checkDeepEqual,
	openBrowserPage,
	launchBrowser,
	siteOrigin,
} from "./effects/browser.ts";
import { TextFiles } from "./effects/files.ts";
import { VIEWPORTS } from "./page-session.ts";
import { pickerRegressions } from "./picker-regressions.ts";
import { baselineDirectory } from "./smoke-dirs.ts";
import {
	menuEscapeKeepsPinnedPoint,
	navigation,
	overflow,
	points,
	settings,
	settingsTrigger,
} from "./smoke-interactions.ts";
import {
	crowdedLegend,
	quizResultRow,
	sectionHeaders,
} from "./smoke-layout.ts";
import { axisHaloFailures } from "./smoke-page-checks.ts";
import { capture, type CapturePaths } from "./smoke-screenshots.ts";

const Options = Schema.Struct({
	origin: Schema.optional(
		Schema.String.check(
			Schema.makeFilter((url) => URL.canParse(url) || "Expected an origin URL"),
		),
	),
	out: Schema.NonEmptyString,
	compare: Schema.optional(Schema.String),
});

/** The viewport width from which the chart settings menu is shown. */
const SETTINGS_MENU_MIN_WIDTH = 640;

/** The plot has been measured and the fonts have arrived. */
const loadPage = Effect.fnUntraced(function* (page: Page, origin: string) {
	yield* browserOperation("goto", () =>
		page.goto(origin, { waitUntil: "networkidle" }),
	);
	yield* browserOperation("waitFor", () =>
		page.locator('[aria-current="location"]').waitFor(),
	);
	yield* browserOperation("waitForFunction", () =>
		page.waitForFunction(() => {
			const plot = document.querySelector<HTMLElement>(
				"#cost-vs-score [data-chart-width]",
			);
			return (
				plot !== null &&
				Math.abs(
					Number(plot.dataset.chartWidth) - plot.getBoundingClientRect().width,
				) < 1
			);
		}),
	);
	yield* browserOperation("evaluate", () =>
		page.evaluate(() => document.fonts.ready),
	);
});

const settingsMenu = Effect.fnUntraced(function* (
	page: Page,
	width: number,
	paths: CapturePaths,
) {
	yield* settings(page);
	yield* menuEscapeKeepsPinnedPoint(page);
	yield* browserOperation("click", () => settingsTrigger(page).click());
	yield* capture(page, `${width}-settings`, paths);
	yield* browserOperation("press", () => page.keyboard.press("Escape"));
});

const checkAxisHalos = Effect.fnUntraced(function* (page: Page) {
	yield* checkDeepEqual(
		yield* browserRead(Schema.Array(Schema.String), "Check axis halos", () =>
			page.evaluate(axisHaloFailures),
		),
		[],
	);
});

const interactions = Effect.fnUntraced(function* (
	page: Page,
	origin: string,
	width: number,
) {
	yield* points(page);
	if (width === VIEWPORTS.phone.width) yield* overflow(page);
	yield* navigation(page);
	yield* quizResultRow(page, origin, width);
	if (width !== VIEWPORTS.desktop.width) return;
	yield* crowdedLegend(page, origin);
	yield* browserOperation("Picker regressions", () =>
		pickerRegressions(page, origin),
	);
});

/** A still, dark page that records its uncaught errors. */
const openDarkPage = Effect.fnUntraced(function* (
	browser: Browser,
	size: { width: number; height: number },
) {
	const page = yield* openBrowserPage(browser, {
		viewport: size,
		reducedMotion: "reduce",
		colorScheme: "dark",
	});
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	return { page, errors };
});

const viewport = Effect.fnUntraced(function* (
	browser: Browser,
	size: { width: number; height: number },
	origin: string,
	paths: CapturePaths,
) {
	const { width } = size;
	const { page, errors } = yield* openDarkPage(browser, size);
	yield* loadPage(page, origin);
	yield* capture(page, `${width}-initial`, paths);
	if (width >= SETTINGS_MENU_MIN_WIDTH) yield* settingsMenu(page, width, paths);
	yield* sectionHeaders(page);
	yield* checkAxisHalos(page);
	yield* interactions(page, origin, width);
	yield* checkDeepEqual(errors, []);

	yield* Console.log(
		`${width}px: section header rows, axis halos, point pinning, section jumps and the quiz result row passed, ${paths.baselineDir === undefined ? "screenshots recorded" : "screenshots matched"} (settings on desktop, overflow arrows on the phone)`,
	);
}, Effect.scoped);

const readOptions = commandOptions(
	Options,
	() =>
		parseArgs({
			options: {
				origin: { type: "string" },
				out: { type: "string", default: "/tmp/slopsubs-smoke" },
				compare: { type: "string" },
			},
		}).values,
);

const main = Effect.gen(function* () {
	const values = yield* readOptions;
	const baselineDir = yield* baselineDirectory(values.out, values.compare);
	const files = yield* TextFiles;
	yield* files.makeDirectory(values.out);
	const origin = yield* siteOrigin(values.origin);
	const browser = yield* launchBrowser({ headless: true });
	const paths = { out: values.out, baselineDir };
	yield* viewport(browser, VIEWPORTS.desktop, origin, paths);
	yield* viewport(browser, VIEWPORTS.phone, origin, paths);
});

await Effect.runPromise(
	Effect.scoped(main).pipe(Effect.provide(TextFiles.layer)),
);
