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
import { loadDrawn, settle } from "./page-session.ts";
import { focusHidden } from "./smoke-focus.ts";

/** Playwright's observations are decoded like any value out of the browser. */
export function hasFocus(locator: Locator) {
	return browserRead(Schema.Boolean, "Read focus", () =>
		locator.evaluate((el) => el === document.activeElement),
	);
}

function countOf(locator: Locator) {
	return browserRead(Schema.Int, "Count elements", () => locator.count());
}

export function press(page: Page, key: string) {
	return browserOperation(`Press ${key}`, () => page.keyboard.press(key));
}

/** What has the focus is all in sight: inside the window, uncut and uncovered.
 * Looks after two frames, since a removal moves things after its key press. */
export const checkFocusInSight = Effect.fnUntraced(function* (page: Page) {
	yield* settle(page);
	yield* checkEqual(yield* focusHidden(page), "");
});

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

/** The plans whose box, or the week over it, rises out of its column and covers
 * the answer. */
function risen(columns: Element[]) {
	return columns.flatMap((column) => {
		const { top } = column.getBoundingClientRect();
		const parts = [...column.querySelectorAll(".stage-box, .stage-week")];
		return parts.some((part) => part.getBoundingClientRect().top < top - 1)
			? [`${column.querySelector("h2")?.textContent} covers the answer`]
			: [];
	});
}

const outOfPlace = Effect.fnUntraced(function* (page: Page) {
	const wide = yield* browserRead(
		Schema.Array(Schema.String),
		"Measure the names and prices",
		() => page.locator("h1, .stage-name, .price").evaluateAll(spilled),
	);
	const tall = yield* browserRead(
		Schema.Array(Schema.String),
		"Measure the boxes",
		() => page.locator(".column").evaluateAll(risen),
	);
	return [...wide, ...tall].join("; ");
});

/** Whatever the week's size, the title, the boxes, the names in them and the
 * prices keep to their places. */
export const answersFit = Effect.fnUntraced(function* (page: Page) {
	const slider = page.getByRole("slider");
	const answers = new Set<string>();
	for (const key of ["Home", ...Array<string>(10).fill("PageUp")]) {
		yield* browserOperation("Move the slider", () => slider.press(key));
		answers.add(yield* answer(page));
		yield* checkEqual(yield* outOfPlace(page), "");
	}
	yield* checkTrue(answers.size > 1, "One plan answers every size of week");
});

/** The button for the list of plans: a phone's at the bottom of the screen, or a
 * wide window's over the charts. */
function plansButton(page: Page) {
	return page.getByRole("button", { name: /^Choose plans/ });
}

/** Opens the list of plans. */
export const openPlans = Effect.fnUntraced(function* (page: Page) {
	yield* browserOperation("Open the list of plans", () =>
		plansButton(page).click(),
	);
	yield* checkEqual(yield* countOf(page.getByRole("dialog")), 1);
});

/** A press on a plan puts its box beside the others, and another takes it out.
 * The plan keeps the focus. */
export const choosing = Effect.fnUntraced(function* (page: Page) {
	const boxes = page.locator(".stage-name");
	const before = yield* countOf(boxes);
	yield* openPlans(page);
	const plan = page
		.locator(".brand button", { hasText: "$" })
		.filter({ visible: true })
		.last();
	for (const more of [1, 0]) {
		yield* browserOperation("Press a plan", () => plan.press("Enter"));
		yield* checkEqual(yield* countOf(boxes), before + more);
		yield* checkTrue(yield* hasFocus(plan), "Pressing a plan drops the focus");
	}
	yield* press(page, "Escape");
});

/** Taking a box out moves the focus to the button of the one beside it. */
export const removing = Effect.fnUntraced(function* (page: Page) {
	const buttons = page.getByRole("button", { name: /^Remove / });
	const before = yield* countOf(buttons);
	yield* browserOperation("Take the first box out", () =>
		buttons.first().press("Enter"),
	);
	yield* checkEqual(yield* countOf(buttons), before - 1);
	yield* checkTrue(
		yield* hasFocus(buttons.first()),
		"Taking a box out drops the focus",
	);
	yield* checkFocusInSight(page);
	yield* browserOperation("Take the last box out", () =>
		buttons.last().press("Enter"),
	);
	yield* checkTrue(
		yield* hasFocus(buttons.last()),
		"Taking the last box out drops the focus",
	);
	yield* checkFocusInSight(page);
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

/** How much of a point shows before Tab reaches it. */
const SLIVER_PX = 6;

/** Tab scrolls to all of a chart point that barely showed at the window's
 * bottom. */
export const tabToPoint = Effect.fnUntraced(function* (page: Page) {
	const stop = page
		.locator('#cost-vs-score svg g[role="button"][tabindex="0"]')
		.first();
	yield* browserOperation("Focus the chart's Tab stop", () => stop.focus());
	yield* press(page, "Shift+Tab");
	yield* browserOperation("Leave a sliver of the point in the window", () =>
		stop.evaluate((point, shown) => {
			const { top } = point.getBoundingClientRect();
			window.scrollBy({
				top: top + shown - window.innerHeight,
				behavior: "instant",
			});
		}, SLIVER_PX),
	);
	yield* press(page, "Tab");
	yield* checkTrue(yield* hasFocus(stop), "Tab does not reach the point");
	yield* checkFocusInSight(page);
});

/** Escape in a list closes the list alone: the pinned point stays, and
 * the focus goes back to the button that opened it. */
export const listEscape = Effect.fnUntraced(function* (page: Page) {
	yield* pinFirstPoint(page);
	yield* openPlans(page);
	yield* press(page, "Escape");
	yield* checkEqual(yield* countOf(page.getByRole("dialog")), 0);
	yield* checkTrue(
		yield* hasFocus(plansButton(page)),
		"Focus is not on the list's button",
	);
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
