// Keyboard and pointer checks on the built page: its week, then its charts.

import { Effect, Schema } from "effect";
import type { Locator, Page } from "playwright-core";
import plans from "../src/data/plans.json" with { type: "json" };
import { PINNABLE_CHARTS } from "../src/lib/pinnable-charts.ts";
import {
	browserOperation,
	browserRead,
	checkEqual,
	checkTrue,
} from "./effects/browser.ts";
import { loadDrawn } from "./page-session.ts";

/** Playwright's observations are decoded like any value out of the browser. */
export function hasFocus(locator: Locator) {
	return browserRead(Schema.Boolean, "Read focus", () =>
		locator.evaluate((el) => el === document.activeElement),
	);
}

function countOf(locator: Locator) {
	return browserRead(Schema.Int, "Count elements", () => locator.count());
}

function press(page: Page, key: string) {
	return browserOperation(`Press ${key}`, () => page.keyboard.press(key));
}

/** The plan the page names, which its heading starts with. */
function answer(page: Page) {
	return browserRead(Schema.NonEmptyString, "Read the answer", () =>
		page.getByRole("heading", { level: 1 }).innerText(),
	);
}

/** Waits until the URL holds the week, a moment after its last change. */
function weekInUrl(page: Page) {
	return browserOperation("Wait for the week in the URL", () =>
		page.waitForFunction(() => new URL(location.href).searchParams.has("fit")),
	);
}

/** The strip and the amount each size the week, and the answer follows. */
export const week = Effect.fnUntraced(function* (page: Page) {
	const opening = yield* answer(page);
	yield* browserOperation("Move the week to its largest", () =>
		page.getByRole("slider").press("End"),
	);
	yield* checkTrue(
		(yield* answer(page)) !== opening,
		"The largest week keeps the opening answer",
	);
	yield* weekInUrl(page);
	yield* browserOperation("Type the opening amount", () =>
		page.getByRole("spinbutton", { name: "Dollars a week" }).fill("250"),
	);
	yield* checkEqual(yield* answer(page), opening);
});

/** How far along the strip its handle stands, and what that hides with the
 * ground around it. It stops half its width short of the strip's ends. */
function handleFootprint(slider: HTMLInputElement) {
	const style = getComputedStyle(slider);
	const { left, width } = slider.getBoundingClientRect();
	const percent = slider.valueAsNumber;
	function px(name: string) {
		return Number.parseFloat(style.getPropertyValue(name));
	}
	const start = left + (percent / 100) * (width - px("--handle-w"));
	return {
		percent,
		left: start - px("--handle-edge"),
		right: start + px("--handle-w") + px("--handle-edge"),
	};
}

/** The words of these in sight, and whether each is cut. A press misses what is
 * clipped, so a cut word has one end within reach, or lies under the handle. */
function wordsInSight(
	spans: Element[],
	handle: { left: number; right: number },
) {
	return spans.flatMap((span) =>
		Array.from(span.childNodes)
			.filter((node) => node instanceof Text)
			.flatMap((word) => {
				const range = document.createRange();
				range.selectNodeContents(word);
				const { left, right, top, height } = range.getBoundingClientRect();
				const [start, end] = [left + 1, right - 1].map((x) =>
					document.elementsFromPoint(x, top + height / 2).includes(span),
				);
				if (!start && !end) return [];
				const covered = left < handle.right && right > handle.left;
				return [{ word: word.data, cut: covered || start !== end }];
			}),
	);
}

const Footprint = Schema.Struct({
	percent: Schema.Finite,
	left: Schema.Finite,
	right: Schema.Finite,
});

const WordsInSight = Schema.Array(
	Schema.Struct({ word: Schema.String, cut: Schema.Boolean }),
);

/** Fails if a word on the strip is cut. Says how far along the handle is, and
 * how many words are in sight there. */
const checkWords = Effect.fnUntraced(function* (page: Page) {
	const handle = yield* browserRead(Footprint, "Read the handle's place", () =>
		page.getByRole("slider").evaluate(handleFootprint),
	);
	const words = yield* browserRead(WordsInSight, "Read the strip's words", () =>
		page
			.locator("div:has(> .strip-range) span")
			.evaluateAll(wordsInSight, handle),
	);
	const place = `${handle.percent}%: `;
	const cut = words.filter((shown) => shown.cut).map(({ word }) => word);
	yield* checkEqual(place + cut.join("; "), place);
	return { percent: handle.percent, count: words.length };
});

/** Wherever the handle stands, each word on the strip is whole or out of sight.
 * On the smallest budget most blocks are hollow, and one keeps its words even
 * with the handle in it. */
export const stripWords = Effect.fnUntraced(function* (page: Page) {
	yield* browserOperation("Choose the smallest budget", () =>
		page
			.getByRole("combobox", { name: "Monthly budget" })
			.selectOption({ index: 1 }),
	);
	yield* browserOperation("Move the week to its smallest", () =>
		page.getByRole("slider").press("Home"),
	);
	let { percent, count } = yield* checkWords(page);
	while (percent < 100) {
		yield* press(page, "ArrowRight");
		const next = yield* checkWords(page);
		yield* checkTrue(next.percent > percent, `The handle stops at ${percent}%`);
		percent = next.percent;
		count += next.count;
	}
	yield* checkTrue(count > 0, "The strip shows no words");
});

function detailsCloser(page: Page) {
	return page.getByRole("button", { name: "Close details" });
}

/** Pins the first point of the cost vs score chart from the keyboard. */
const pinFirstPoint = Effect.fnUntraced(function* (page: Page) {
	const point = page.locator('#cost-vs-score svg g[role="button"]').first();
	yield* browserOperation("focus", () => point.focus());
	yield* press(page, "Enter");
	yield* checkEqual(yield* countOf(detailsCloser(page)), 1);
	return point;
});

/** A pinned point's card closes from the keyboard, and the focus inside it goes
 * back to the point. */
export const points = Effect.fnUntraced(function* (page: Page) {
	const point = yield* pinFirstPoint(page);
	yield* browserOperation("Close the card", () =>
		detailsCloser(page).press("Enter"),
	);
	yield* checkEqual(yield* countOf(detailsCloser(page)), 0);
	yield* checkTrue(yield* hasFocus(point), "Focus is not on the closed point");
});

/** Opens the plan list from its word in the chart's sentence. */
export const openPlanList = Effect.fnUntraced(function* (page: Page) {
	const word = page
		.locator("#charts")
		.getByRole("button", { name: /^\d+ plans$/ });
	yield* browserOperation("Open the plan list", () => word.click());
	yield* checkEqual(yield* countOf(page.getByRole("dialog")), 1);
	return word;
});

/** Escape in the plan list closes the list alone: the pinned point stays, and
 * focus goes back to the word that opened it. */
export const planList = Effect.fnUntraced(function* (page: Page) {
	yield* pinFirstPoint(page);
	const word = yield* openPlanList(page);
	yield* press(page, "Escape");
	yield* checkEqual(yield* countOf(page.getByRole("dialog")), 0);
	yield* checkTrue(yield* hasFocus(word), "Focus is not on the list's word");
	yield* checkEqual(yield* countOf(detailsCloser(page)), 1);
	yield* press(page, "Escape");
	yield* checkEqual(yield* countOf(detailsCloser(page)), 0);
});

const openTab = Effect.fnUntraced(function* (page: Page, chart: string) {
	const tab = page
		.getByRole("navigation", { name: "Charts", exact: true })
		.locator(`a[href*="chart=${chart}"]`);
	yield* browserOperation("Open a chart", () => tab.click());
	yield* browserOperation("Wait for the chart", () =>
		page.locator(`#${chart}`).waitFor(),
	);
	return yield* browserRead(
		Schema.Struct({
			current: Schema.NullOr(Schema.String),
			param: Schema.NullOr(Schema.String),
		}),
		"Read the open chart",
		() =>
			tab.evaluate((link) => ({
				current: link.getAttribute("aria-current"),
				param: new URL(location.href).searchParams.get("chart"),
			})),
	);
});

/** The names of the points that something else covers at their own center. */
function coveredPoints(rings: Element[]) {
	return rings.flatMap((ring) => {
		ring.scrollIntoView({ block: "center", behavior: "instant" });
		const { x, y, width, height } = ring.getBoundingClientRect();
		const top = document.elementFromPoint(x + width / 2, y + height / 2);
		const point = ring.closest("[aria-label]");
		return point?.contains(top) ? [] : [point?.getAttribute("aria-label")];
	});
}

/** Each tab opens its own chart and names it in the URL, and a press at the
 * center of any of its points reaches that point. */
export const tabs = Effect.fnUntraced(function* (page: Page) {
	for (const chart of PINNABLE_CHARTS.toReversed()) {
		const { current, param } = yield* openTab(page, chart);
		yield* checkEqual(current, "true");
		yield* checkEqual(param, chart);
		const rings = page.locator(`#${chart} svg [role="button"] > circle`);
		yield* checkTrue((yield* countOf(rings)) > 0, `${chart} has no points`);
		const covered = yield* browserRead(
			Schema.Array(Schema.String),
			"Look for covered points",
			() => rings.evaluateAll(coveredPoints),
		);
		yield* checkEqual(covered.join("; "), "");
	}
});

/** Charting the week's plans takes the keyboard to their chart, whose sentence
 * then stands in the focus ring. */
export const proof = Effect.fnUntraced(function* (page: Page) {
	yield* browserOperation("Chart the week's plans", () =>
		page.getByRole("button", { name: /^Chart the / }).press("Enter"),
	);
	const sentence = page.locator("#cost-vs-score h2:focus + p");
	yield* browserOperation("Wait for the focus", () => sentence.waitFor());
	const ring = yield* browserRead(Schema.String, "Read the focus ring", () =>
		sentence.evaluate((words) => getComputedStyle(words).outlineStyle),
	);
	yield* checkEqual(ring, "solid");
});

/** With every plan and model on the cost chart, the last model's name under it
 * is still in reach. */
export const crowdedNames = Effect.fnUntraced(function* (
	page: Page,
	origin: string,
) {
	const url = new URL(origin);
	const families = new Set(plans.flatMap((plan) => plan.families));
	url.searchParams.set("plans", JSON.stringify(plans.map((plan) => plan.id)));
	url.searchParams.set("families", JSON.stringify([...families]));
	yield* loadDrawn(page, url.href);
	const last = page.locator("[data-model-legend] button").last();
	yield* browserOperation("Pin the last model", () => last.click());
	const pressed = yield* browserRead(Schema.String, "Read the last model", () =>
		last.getAttribute("aria-pressed"),
	);
	yield* checkEqual(pressed, "true");
});
