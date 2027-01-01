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
import { checkSameImages, downloads } from "./smoke-downloads.ts";
import {
	answersFit,
	choosing,
	crowdedNames,
	everyPlan,
	openEveryPlan,
	openPlans,
	listEscape,
	points,
	removing,
	tabs,
	tabToPoint,
	week,
} from "./smoke-interactions.ts";
import { listHead, planNames, swapping } from "./smoke-lists.ts";
import { axisHaloFailures } from "./smoke-page-checks.ts";
import { capture, type CapturePaths, keepImage } from "./smoke-screenshots.ts";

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

type Shots = { origin: string; viewport: ViewportName; paths: CapturePaths };

/** Each page as it opens, and the list of plans. */
const pageShots = Effect.fnUntraced(function* (
	page: Page,
	{ origin, viewport, paths }: Shots,
) {
	yield* loadDrawn(page, origin);
	yield* capture(page, `${viewport}-week`, paths);
	yield* openPlans(page);
	yield* capture(page, `${viewport}-plans`, paths);
	yield* loadDrawn(page, origin);
	yield* openEveryPlan(page);
	yield* capture(page, `${viewport}-every-plan`, paths);
});

/** The proof: a flat chart, and 3D. */
const chartShots = Effect.fnUntraced(function* (
	page: Page,
	{ origin, viewport, paths }: Shots,
) {
	yield* loadDrawn(page, `${origin}?chart=cost-vs-score`);
	yield* capture(page, `${viewport}-chart`, paths);
	yield* loadDrawn(page, `${origin}?chart=tradeoffs`);
	yield* capture(page, `${viewport}-tradeoffs`, paths);
	yield* checkDeepEqual(
		yield* browserRead(Schema.Array(Schema.String), "Check axis halos", () =>
			page.evaluate(axisHaloFailures),
		),
		[],
	);
});

/** What the visitor changes over, in and under the boxes. */
const comparing = Effect.fnUntraced(function* (
	page: Page,
	viewport: ViewportName,
) {
	yield* week(page);
	yield* choosing(page);
	// A phone has no room for "Swap": its list does the same in two presses.
	if (viewport !== "phone") {
		yield* swapping(page);
		yield* planNames(page);
		yield* listHead(page);
	}
	yield* removing(page);
});

const interactions = Effect.fnUntraced(function* (
	page: Page,
	{ origin, viewport }: Shots,
) {
	yield* loadDrawn(page, origin);
	yield* comparing(page, viewport);
	yield* tabToPoint(page);
	yield* points(page);
	yield* listEscape(page);
	yield* tabs(page);
	yield* everyPlan(page);
	yield* answersFit(page);
	yield* crowdedNames(page, origin);
});

const checkViewport = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: ViewportName,
	paths: CapturePaths,
) {
	const { page, errors } = yield* openDarkPage(browser, viewport);
	const shots = { origin, viewport, paths };
	yield* pageShots(page, shots);
	yield* chartShots(page, shots);
	yield* interactions(page, shots);
	const images = yield* downloads(page, origin);
	for (const [chart, image] of images)
		yield* keepImage(page, { name: `${viewport}-${chart}-png`, image }, paths);
	yield* checkDeepEqual(errors, []);
	yield* Console.log(
		`${viewport}: the week, choosing plans, points, chart tabs, every plan, names and prices, axis halos and downloaded images passed, ${paths.baselineDir === undefined ? "screenshots recorded" : "screenshots matched"}`,
	);
	return images;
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
	const images = yield* Effect.forEach(
		Struct.keys(VIEWPORTS),
		(viewport) => checkViewport(browser, origin, viewport, paths),
		{ concurrency: 2 },
	);
	yield* checkSameImages(images);
});

await Effect.runPromise(
	Effect.scoped(main).pipe(Effect.provide(TextFiles.layer)),
);
