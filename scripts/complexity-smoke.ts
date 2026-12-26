// Checks the built page before and after a refactor. Record a baseline first;
// rerun with --compare against it to check screenshots as well as interactions.
import { parseArgs } from "node:util";
import { Console, Effect, Schema, Struct } from "effect";
import type { Browser, Page } from "playwright-core";
import { commandOptions } from "./effects/arguments.ts";
import {
	browserRead,
	checkDeepEqual,
	openBrowserPage,
	launchBrowser,
	siteOrigin,
} from "./effects/browser.ts";
import { TextFiles } from "./effects/files.ts";
import { loadDrawn, VIEWPORTS, type ViewportName } from "./page-session.ts";
import { baselineDirectory } from "./smoke-dirs.ts";
import {
	crowdedNames,
	openPlanList,
	planList,
	points,
	tabs,
	week,
} from "./smoke-interactions.ts";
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

/** A still, dark page that records its uncaught errors. */
const openDarkPage = Effect.fnUntraced(function* (
	browser: Browser,
	viewport: ViewportName,
) {
	const page = yield* openBrowserPage(browser, {
		viewport: VIEWPORTS[viewport],
		reducedMotion: "reduce",
		colorScheme: "dark",
	});
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	return { page, errors };
});

/** The page as it opens, then its proof: a chart, a list over it, and 3D. */
const screenshots = Effect.fnUntraced(function* (
	page: Page,
	{
		origin,
		viewport,
		paths,
	}: { origin: string; viewport: ViewportName; paths: CapturePaths },
) {
	yield* loadDrawn(page, origin);
	yield* capture(page, `${viewport}-week`, paths);
	yield* loadDrawn(page, `${origin}?chart=cost-vs-score`);
	yield* capture(page, `${viewport}-chart`, paths);
	yield* openPlanList(page);
	yield* capture(page, `${viewport}-plans`, paths);
	yield* loadDrawn(page, `${origin}?chart=tradeoffs`);
	yield* capture(page, `${viewport}-tradeoffs`, paths);
	yield* checkDeepEqual(
		yield* browserRead(Schema.Array(Schema.String), "Check axis halos", () =>
			page.evaluate(axisHaloFailures),
		),
		[],
	);
});

const interactions = Effect.fnUntraced(function* (page: Page, origin: string) {
	yield* loadDrawn(page, origin);
	yield* week(page);
	yield* points(page);
	yield* planList(page);
	yield* tabs(page);
	yield* crowdedNames(page, origin);
});

const checkViewport = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
	paths: CapturePaths,
) {
	const { page, errors } = yield* openDarkPage(browser, viewport);
	yield* screenshots(page, { origin, viewport, paths });
	yield* interactions(page, origin);
	yield* checkDeepEqual(errors, []);
	yield* Console.log(
		`${viewport}: the week, points, plan list, chart tabs, crowded names and axis halos passed, ${paths.baselineDir === undefined ? "screenshots recorded" : "screenshots matched"}`,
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
	yield* Effect.forEach(
		Struct.keys(VIEWPORTS),
		(viewport) => checkViewport(browser, origin, viewport, paths),
		{ concurrency: 2 },
	);
});

await Effect.runPromise(
	Effect.scoped(main).pipe(Effect.provide(TextFiles.layer)),
);
