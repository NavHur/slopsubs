// Draws public/og.png from brand/card.html, and public/apple-touch-icon.png from
// the favicon. Run `bun run render-brand-images` after changing either source.

import { fileURLToPath } from "node:url";
import { Console, Effect } from "effect";
import type { Browser } from "playwright-core";
import {
	browserOperation,
	launchBrowser,
	openBrowserPage,
} from "./effects/browser.ts";

const IMAGES = [
	{
		source: new URL("brand/card.html", import.meta.url),
		image: new URL("../public/og.png", import.meta.url),
		size: { width: 1200, height: 630 },
	},
	{
		source: new URL("../public/favicon.svg", import.meta.url),
		image: new URL("../public/apple-touch-icon.png", import.meta.url),
		size: { width: 180, height: 180 },
	},
];

const draw = Effect.fnUntraced(function* (
	browser: Browser,
	{ source, image, size }: (typeof IMAGES)[number],
) {
	const page = yield* openBrowserPage(browser, { viewport: size });
	yield* browserOperation("Open the source", () => page.goto(source.href));
	yield* browserOperation("Wait for the fonts", () =>
		page.evaluate(() => document.fonts.ready),
	);
	// A font that fails to load would draw the card in a fallback without a word.
	if (source.pathname.endsWith(".html"))
		yield* browserOperation("Load Anybody", () =>
			page.evaluate(async () => {
				const faces = await document.fonts.load("900 1em Anybody");
				if (faces.length === 0) throw new Error("No Anybody face loaded");
			}),
		);
	const path = fileURLToPath(image);
	yield* browserOperation("Save the image", () => page.screenshot({ path }));
	yield* Console.log(`Wrote ${path}`);
}, Effect.scoped);

const main = Effect.gen(function* () {
	const browser = yield* launchBrowser();
	for (const image of IMAGES) yield* draw(browser, image);
});

await Effect.runPromise(Effect.scoped(main));
