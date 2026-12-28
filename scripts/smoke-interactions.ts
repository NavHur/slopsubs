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

/** The slider and the amount each size the week, and the answer follows. */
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

/** The texts wider than what they stand on. */
function spilled(blocks: Element[]) {
	return blocks
		.filter((block) => block.scrollWidth > block.clientWidth + 1)
		.map((block) => block.textContent);
}

/** Whatever the week's size, the answer's name keeps to its box and the price to
 * its label. */
export const answersFit = Effect.fnUntraced(function* (page: Page) {
	const slider = page.getByRole("slider");
	const answers = new Set<string>();
	for (const key of ["Home", ...Array<string>(10).fill("PageUp")]) {
		yield* browserOperation("Move the slider", () => slider.press(key));
		answers.add(yield* answer(page));
		const wide = yield* browserRead(
			Schema.Array(Schema.String),
			"Measure the answer",
			() => page.locator("h1, .price-label").evaluateAll(spilled),
		);
		yield* checkEqual(wide.join("; "), "");
	}
	yield* checkTrue(answers.size > 1, "One plan answers every size of week");
});

/** A box shows what its size rests on, hides it again, and keeps the focus. */
export const shelves = Effect.fnUntraced(function* (page: Page) {
	const box = page.locator(".shelf-item button").first();
	const details = page.locator(".shelf-open");
	for (const shown of [1, 0]) {
		yield* browserOperation("Press a box", () => box.press("Enter"));
		yield* checkEqual(yield* countOf(details), shown);
		yield* checkTrue(yield* hasFocus(box), "Pressing a box drops the focus");
	}
});

/** Follows a link to the site's other page, whose title then has the focus. */
const follow = Effect.fnUntraced(function* (
	page: Page,
	link: Locator,
	path: string,
) {
	yield* browserOperation("Follow a link", () => link.press("Enter"));
	yield* browserOperation("Wait for its page", () =>
		page.waitForURL(({ pathname }) => pathname === path),
	);
	yield* browserOperation(`Wait for the focus on the title of ${path}`, () =>
		page.locator("h1:focus").waitFor(),
	);
});

export function openEveryPlan(page: Page) {
	return follow(page, page.getByRole("link", { name: "Every plan" }), "/plans");
}

/** On the page with every plan, a size of week leads to its answer. */
export const everyPlan = Effect.fnUntraced(function* (page: Page) {
	const opening = yield* answer(page);
	yield* openEveryPlan(page);
	const sizes = page.getByRole("columnheader").getByRole("link");
	yield* follow(page, sizes.filter({ visible: true }).last(), "/");
	yield* checkTrue(
		(yield* answer(page)) !== opening,
		"The largest size of week keeps the opening answer",
	);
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
