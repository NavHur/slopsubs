// Screenshots the page and, given a baseline, compares the pixels against it.

import { join } from "node:path";
import { Console, Effect, Schema } from "effect";
import type { Page } from "playwright-core";
import { browserOperation, browserRead, checkTrue } from "./effects/browser.ts";
import { TextFiles } from "./effects/files.ts";

const MAX_CHANNEL_DELTA = 1;

const MAX_CHANGED_CHANNEL_SHARE = 0.0001;

/** Long enough for the pointer-leave preview to clear before a screenshot. */
const PREVIEW_CLEAR_MS = 400;

const ImageDifference = Schema.Struct({
	sameSize: Schema.Boolean,
	maxDelta: Schema.Finite,
	changedChannels: Schema.Int,
	channels: Schema.Int,
});

/** Runs in the page: how far two PNGs' pixels differ. */
async function compareImages(images: string[]) {
	const [a, b] = await Promise.all(
		images.map(async (image) => {
			const bytes = Uint8Array.from(atob(image), (char) => char.charCodeAt(0));
			const blob = new Blob([bytes], { type: "image/png" });
			const bitmap = await createImageBitmap(blob);
			const canvas = document.createElement("canvas");
			Object.assign(canvas, { width: bitmap.width, height: bitmap.height });
			const context = canvas.getContext("2d");
			if (!context) throw new Error("No screenshot decoding context");
			context.drawImage(bitmap, 0, 0);
			return context.getImageData(0, 0, canvas.width, canvas.height).data;
		}),
	);
	let maxDelta = 0;
	let changedChannels = 0;
	for (const [i, value] of a.entries()) {
		const delta = Math.abs(value - b[i]);
		maxDelta = Math.max(maxDelta, delta);
		changedChannels += Number(delta !== 0);
	}
	const sameSize = a.length === b.length;
	return { sameSize, maxDelta, changedChannels, channels: a.length };
}

const imageDifference = Effect.fnUntraced(function* (
	page: Page,
	before: Buffer,
	after: Buffer,
) {
	return yield* browserRead(ImageDifference, "Decode screenshots", () =>
		page.evaluate(compareImages, [
			before.toString("base64"),
			after.toString("base64"),
		]),
	);
});

const checkImage = Effect.fnUntraced(function* (
	name: string,
	difference: typeof ImageDifference.Type,
) {
	yield* checkTrue(difference.sameSize, `${name}: screenshot size differs`);
	// Chromium's clipped edge fades can differ by one channel level on a few pixels.
	yield* checkTrue(
		difference.maxDelta <= MAX_CHANNEL_DELTA,
		`${name}: rendered pixels differ`,
	);
	yield* checkTrue(
		difference.changedChannels <=
			difference.channels * MAX_CHANGED_CHANNEL_SHARE,
		`${name}: too many pixels differ`,
	);
});

export type CapturePaths = { out: string; baselineDir?: string };

export const capture = Effect.fnUntraced(function* (
	page: Page,
	name: string,
	paths: CapturePaths,
) {
	yield* browserOperation("move", () => page.mouse.move(0, 0));
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(PREVIEW_CLEAR_MS),
	);
	const image = yield* browserOperation("screenshot", () =>
		page.screenshot({ animations: "disabled" }),
	);
	yield* keepImage(page, { name, image }, paths);
});

/** Writes an image out and, given a baseline, compares it with the one there. */
export const keepImage = Effect.fnUntraced(function* (
	page: Page,
	{ name, image }: { name: string; image: Buffer },
	paths: CapturePaths,
) {
	const files = yield* TextFiles;
	const before =
		paths.baselineDir === undefined
			? undefined
			: yield* files.readBytes(join(paths.baselineDir, `${name}.png`));
	yield* files.write(join(paths.out, `${name}.png`), image);
	if (before === undefined) return;
	const difference = yield* imageDifference(page, before, image);
	yield* Console.log(name, difference);
	yield* checkImage(name, difference);
});
