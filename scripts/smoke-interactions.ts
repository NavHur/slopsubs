// Keyboard and pointer checks on the built home page.

import { Effect, Schema } from "effect";
import type { Locator, Page } from "playwright-core";
import {
	browserOperation,
	browserRead,
	checkEqual,
	checkTrue,
} from "./effects/browser.ts";

/** Long enough for a section-jump scroll to end and the nav to mark its target. */
const SECTION_JUMP_MS = 1100;

/** Playwright's observations are decoded like any value out of the browser. */
function menuExpanded(trigger: Locator) {
	return browserRead(Schema.NullOr(Schema.String), "Read aria-expanded", () =>
		trigger.getAttribute("aria-expanded"),
	);
}

function hasFocus(locator: Locator) {
	return browserRead(Schema.Boolean, "Read focus", () =>
		locator.evaluate((el) => el === document.activeElement),
	);
}

function countOf(locator: Locator) {
	return browserRead(Schema.Int, "Count elements", () => locator.count());
}

function currentSection(nav: Locator) {
	return browserRead(Schema.NullOr(Schema.String), "Read current section", () =>
		nav.locator('[aria-current="location"]').textContent(),
	);
}

/** Moves focus off the trigger, so Escape has to bring it back. */
const focusInsideMenu = Effect.fnUntraced(function* (trigger: Locator) {
	yield* browserOperation("focus", () =>
		trigger
			.locator("xpath=following-sibling::div")
			.getByRole("button", { name: "Labels", exact: true })
			.focus(),
	);
});

export function settingsTrigger(page: Page) {
	return page.getByRole("button", { name: "Chart settings", exact: true });
}

function detailsCloser(page: Page) {
	return page.getByRole("button", { name: "Close details" });
}

/** Pins the first point of the cost vs score chart from the keyboard. */
const pinFirstPoint = Effect.fnUntraced(function* (page: Page) {
	yield* browserOperation("focus", () =>
		page.locator('#cost-vs-score svg g[role="button"]').first().focus(),
	);
	yield* browserOperation("press", () => page.keyboard.press("Enter"));
});

const openMenu = Effect.fnUntraced(function* (trigger: Locator) {
	yield* browserOperation("click", () => trigger.click());
});

/** Escape closes the menu and returns focus to its trigger. */
const escapeFromMenu = Effect.fnUntraced(function* (
	page: Page,
	trigger: Locator,
) {
	yield* focusInsideMenu(trigger);
	yield* browserOperation("press", () => page.keyboard.press("Escape"));
	yield* checkEqual(yield* menuExpanded(trigger), "false");
	yield* checkEqual(yield* hasFocus(trigger), true);
});

/** A press outside the menu, or focus moving away, closes it. */
const dismissFromOutside = Effect.fnUntraced(function* (
	page: Page,
	trigger: Locator,
) {
	yield* openMenu(trigger);
	yield* browserOperation("dispatchEvent", () =>
		page.getByRole("heading", { level: 1 }).dispatchEvent("pointerdown"),
	);
	yield* checkEqual(yield* menuExpanded(trigger), "false");
	yield* openMenu(trigger);
	yield* browserOperation("focus", () =>
		page.getByRole("button", { name: "Toggle light and dark theme" }).focus(),
	);
	yield* checkEqual(yield* menuExpanded(trigger), "false");
});

export const settings = Effect.fnUntraced(function* (page: Page) {
	const trigger = settingsTrigger(page);
	yield* openMenu(trigger);
	yield* checkEqual(yield* menuExpanded(trigger), "true");
	yield* escapeFromMenu(page, trigger);
	yield* dismissFromOutside(page, trigger);
});

/** Escape that closes the menu must stop there, leaving a pinned point open. */
export const menuEscapeKeepsPinnedPoint = Effect.fnUntraced(function* (
	page: Page,
) {
	const details = detailsCloser(page);
	yield* pinFirstPoint(page);
	yield* checkEqual(yield* countOf(details), 1);
	const trigger = settingsTrigger(page);
	yield* openMenu(trigger);
	yield* escapeFromMenu(page, trigger);
	yield* checkEqual(yield* countOf(details), 1);
	yield* browserOperation("press", () => page.keyboard.press("Escape"));
	yield* checkEqual(yield* countOf(details), 0);
});

export const points = Effect.fnUntraced(function* (page: Page) {
	const details = detailsCloser(page);
	yield* pinFirstPoint(page);
	yield* checkEqual(yield* countOf(details), 1);
	yield* browserOperation("press", () => page.keyboard.press("Escape"));
	yield* checkEqual(yield* countOf(details), 0);
});

export const navigation = Effect.fnUntraced(function* (page: Page) {
	const nav = page.getByRole("navigation", { name: "Charts", exact: true });
	yield* browserOperation("click", () =>
		nav.getByRole("link", { name: "Tasks per week", exact: true }).click(),
	);
	yield* browserOperation("waitForFunction", () =>
		page.waitForFunction(
			() =>
				new URL(location.href).searchParams.get("chart") === "tasks-per-week",
		),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SECTION_JUMP_MS),
	);
	yield* checkEqual(yield* currentSection(nav), "Tasks per week");
	yield* browserOperation("click", () =>
		nav.getByRole("link", { name: "Cost vs score", exact: true }).click(),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SECTION_JUMP_MS),
	);
	yield* checkEqual(yield* currentSection(nav), "Cost vs score");
});

export const overflow = Effect.fnUntraced(function* (page: Page) {
	const nav = page.getByRole("navigation", { name: "Charts", exact: true });
	const frame = nav.locator("../..");
	yield* browserOperation("evaluate", () =>
		nav.locator("..").evaluate((row) => {
			row.scrollLeft = row.scrollWidth;
			row.dispatchEvent(new Event("scroll"));
		}),
	);
	yield* browserOperation("waitFor", () =>
		frame.getByRole("button", { name: "Scroll left", exact: true }).waitFor(),
	);
	yield* checkEqual(
		yield* countOf(
			frame.getByRole("button", { name: "Scroll right", exact: true }),
		),
		0,
	);
	yield* browserOperation("evaluate", () =>
		page.evaluate(() => document.fonts.dispatchEvent(new Event("loadingdone"))),
	);
	yield* browserOperation("waitFor", () =>
		frame.getByRole("button", { name: "Scroll right", exact: true }).waitFor(),
	);
	const revealed = yield* browserRead(
		Schema.Boolean,
		"Check the current link is in view",
		() =>
			nav.locator('[aria-current="location"]').evaluate((link) => {
				const row = link.closest("nav")?.parentElement;
				if (!row) return false;
				const linkBox = link.getBoundingClientRect();
				const rowBox = row.getBoundingClientRect();
				return linkBox.left >= rowBox.left && linkBox.right <= rowBox.right;
			}),
	);
	yield* checkTrue(revealed, "The current section link is out of view");
});
