// The image that each chart of the built page downloads.

import { Effect, Schema } from "effect";
import type { Page } from "playwright-core";
import { PINNABLE_CHARTS } from "../src/lib/pinnable-charts.ts";
import {
	browserOperation,
	browserRead,
	checkEqual,
	checkTrue,
} from "./effects/browser.ts";
import { TextFiles } from "./effects/files.ts";
import { loadDrawn } from "./page-session.ts";
import { hasFocus } from "./smoke-interactions.ts";

const Texts = Schema.Array(Schema.String);

/** Runs in the page: keeps the text drawn on a canvas from here on. */
function keepDrawnText() {
	const drawn: string[] = [];
	window.drawnText = drawn;
	const { prototype } = CanvasRenderingContext2D;
	const { fillText } = Object.getOwnPropertyDescriptors(prototype);
	Object.defineProperty(prototype, "fillText", {
		value(this: CanvasRenderingContext2D, text: string, x: number, y: number) {
			drawn.push(text.trim());
			fillText.value?.call(this, text, x, y);
		},
	});
}

/** Runs in the page: what the links say, a piece for each of their parts. */
function linkTexts(links: Element[]) {
	return links.flatMap((link) =>
		[...link.childNodes].map((part) => part.textContent?.trim() ?? ""),
	);
}

/** Downloads the open chart's image from the keyboard, whose focus stays on the
 * button. */
const downloadImage = Effect.fnUntraced(function* (page: Page) {
	const files = yield* TextFiles;
	const button = page.getByRole("button", { name: "Download PNG" });
	const [file] = yield* browserOperation("Download the image", () =>
		Promise.all([page.waitForEvent("download"), button.press("Enter")]),
	);
	const path = yield* browserOperation("Finish the download", () =>
		file.path(),
	);
	yield* checkTrue(yield* hasFocus(button), "Downloading drops the focus");
	return yield* files.readBytes(path);
});

/** The open chart's image, which draws text but none of the chart's links. */
const checkedImage = Effect.fnUntraced(function* (page: Page, chart: string) {
	yield* browserOperation("Watch the canvas", () =>
		page.evaluate(keepDrawnText),
	);
	const image = yield* downloadImage(page);
	const drawn = yield* browserRead(Texts, "Read the image's text", () =>
		page.evaluate(() => window.drawnText),
	);
	yield* checkTrue(drawn.length > 0, `${chart}: the image has no text`);
	const links = yield* browserRead(Texts, "Read the chart's links", () =>
		page.locator(`#${chart} a`).evaluateAll(linkTexts),
	);
	const drawnLinks = drawn.filter((text) => links.includes(text));
	yield* checkEqual(drawnLinks.join("; "), "");
	return image;
});

/** Every chart's image, by chart, as the page downloads it at first. */
export const downloads = Effect.fnUntraced(function* (
	page: Page,
	origin: string,
) {
	const images = new Map<string, Buffer>();
	for (const chart of PINNABLE_CHARTS) {
		yield* loadDrawn(page, `${origin}?chart=${chart}`);
		images.set(chart, yield* checkedImage(page, chart));
	}
	// Without names beside the points, the image lists the models under them.
	const [chart] = PINNABLE_CHARTS;
	yield* loadDrawn(page, `${origin}?chart=${chart}&labels=false`);
	images.set(`${chart} with a model list`, yield* checkedImage(page, chart));
	return images;
});

/** A chart lays out for its image on its own, so each screen downloads the
 * same ones. */
export const checkSameImages = Effect.fnUntraced(function* ([
	first,
	...others
]: readonly ReadonlyMap<string, Buffer>[]) {
	for (const [chart, image] of first)
		yield* checkTrue(
			others.every((images) => images.get(chart)?.equals(image)),
			`${chart}: the image depends on the screen it is downloaded on`,
		);
});
