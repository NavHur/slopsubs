// Draws public/og.png and public/apple-touch-icon.png from their pages in brand/.
// Run `bun run render-brand-images` after changing one, or the favicon.

import { fileURLToPath } from "node:url";
import { Console, Effect } from "effect";
import type { Browser, Page } from "playwright-core";
import {
	browserOperation,
	launchBrowser,
	openBrowserPage,
} from "./effects/browser.ts";

type BrandImage = {
	source: URL;
	image: URL;
	size: { width: number; height: number };
	/** The font it is set in, as `document.fonts` takes one. */
	font?: string;
};

const IMAGES: readonly BrandImage[] = [
	{
		source: new URL("brand/card.html", import.meta.url),
		image: new URL("../public/og.png", import.meta.url),
		size: { width: 1200, height: 630 },
		font: '1000 1em "Sofia Sans Extra Condensed"',
	},
	{
		source: new URL("brand/touch-icon.html", import.meta.url),
		image: new URL("../public/apple-touch-icon.png", import.meta.url),
		size: { width: 180, height: 180 },
	},
];

/** A font that fails to load would draw the image in a fallback without a word. */
function loadFont(page: Page, font: string) {
	return browserOperation(`Load ${font}`, () =>
		page.evaluate(async (wanted) => {
			const faces = await document.fonts.load(wanted);
			if (faces.length === 0) throw new Error(`No face loaded for ${wanted}`);
		}, font),
	);
}

const draw = Effect.fnUntraced(function* (
	browser: Browser,
	{ source, image, size, font }: BrandImage,
) {
	const page = yield* openBrowserPage(browser, { viewport: size });
	yield* browserOperation("Open the source", () => page.goto(source.href));
	if (font !== undefined) yield* loadFont(page, font);
	const path = fileURLToPath(image);
	yield* browserOperation("Save the image", () => page.screenshot({ path }));
	yield* Console.log(`Wrote ${path}`);
}, Effect.scoped);

const main = Effect.gen(function* () {
	const browser = yield* launchBrowser();
	for (const image of IMAGES) yield* draw(browser, image);
});

await Effect.runPromise(Effect.scoped(main));
