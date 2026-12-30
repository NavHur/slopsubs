// Checks on the built page's list of plans in a wide window, which need its
// real layout.

import { Effect, Schema } from "effect";
import type { Locator, Page } from "playwright-core";
import {
	browserOperation,
	browserRead,
	checkDeepEqual,
	checkEqual,
	checkTrue,
} from "./effects/browser.ts";
import { hasFocus, openPlans, press } from "./smoke-interactions.ts";

/** The names on the boxes. */
function boxNames(page: Page) {
	return browserRead(Schema.Array(Schema.String), "Read the boxes' names", () =>
		page.locator(".stage-name").allTextContents(),
	);
}

/** Presses "Swap" on the first box and then a plan that isn't compared, which
 * takes that box's place. */
const swapFirst = Effect.fnUntraced(function* (page: Page) {
	const before = yield* boxNames(page);
	const swap = page.getByRole("button", { name: /^Swap / }).first();
	const leaving = yield* browserRead(
		Schema.NonEmptyString,
		"Read the plan to swap",
		() =>
			swap.evaluate(
				(el) =>
					el.closest(".column")?.querySelector(".stage-name")?.textContent,
			),
	);
	yield* browserOperation("Swap a plan", () => swap.press("Enter"));
	const plan = page
		.getByRole("dialog")
		.locator('.brand .toggle[aria-pressed="false"]')
		.first();
	// A faint plan's title goes on to say what it lacks.
	const joining = yield* browserRead(
		Schema.NonEmptyString,
		"Read its replacement",
		() => plan.getAttribute("title").then((title) => title?.split(":")[0]),
	);
	yield* browserOperation("Press its replacement", () => plan.press("Enter"));
	const expected = before.map((name) => (name === leaving ? joining : name));
	yield* checkEqual(
		(yield* boxNames(page)).toSorted().join("; "),
		expected.toSorted().join("; "),
	);
});

/** A plan pressed after "Swap" takes the other's place, and the focus is on the
 * answer once the list closes, since the button left with its plan. */
export const swapping = Effect.fnUntraced(function* (page: Page) {
	yield* swapFirst(page);
	const list = page.getByRole("dialog");
	yield* browserOperation("Close the list", () =>
		list.getByRole("button", { name: "Done" }).press("Enter"),
	);
	yield* checkTrue(
		yield* hasFocus(page.getByRole("heading", { level: 1 })),
		"Swapping a plan drops the focus",
	);
});

/** How opaque a plan's name is, and where its button stands. */
function nameShown(plan: Locator) {
	return browserRead(
		Schema.Struct({
			opacity: Schema.String,
			x: Schema.Number,
			y: Schema.Number,
		}),
		"Read a plan's name",
		() =>
			plan.evaluate((button) => {
				const tier = button.querySelector(".tier");
				const { x, y } = button.getBoundingClientRect();
				const opacity = tier ? getComputedStyle(tier).opacity : "";
				return { opacity, x, y };
			}),
	);
}

/** The first plan in the list that isn't compared and has a name of its own. */
const unpickedPlan = Effect.fnUntraced(function* (page: Page) {
	const unpicked = page
		.locator('.brand .toggle[aria-pressed="false"]')
		.filter({ has: page.locator(".tier") });
	const title = yield* browserRead(
		Schema.NonEmptyString,
		"Read a plan's title",
		() => unpicked.first().getAttribute("title"),
	);
	const plan = page.locator(`.brand .toggle[title="${title}"]`);
	yield* browserOperation("Show the plan", () => plan.scrollIntoViewIfNeeded());
	return plan;
});

const namedOnHover = Effect.fnUntraced(function* (page: Page, plan: Locator) {
	const rest = yield* nameShown(plan);
	yield* checkEqual(rest.opacity, "0");
	yield* browserOperation("Point at the plan", () => plan.hover());
	yield* checkDeepEqual(yield* nameShown(plan), { ...rest, opacity: "1" });
	yield* browserOperation("Point elsewhere", () => page.mouse.move(0, 0));
});

const namedOnFocus = Effect.fnUntraced(function* (page: Page, plan: Locator) {
	yield* browserOperation("Focus the plan", () => plan.focus());
	// Coming back by Tab makes it a focus that shows.
	yield* press(page, "Shift+Tab");
	yield* press(page, "Tab");
	yield* checkEqual((yield* nameShown(plan)).opacity, "1");
});

const namedWhilePicked = Effect.fnUntraced(function* (plan: Locator) {
	yield* browserOperation("Pick the plan", () => plan.press("Enter"));
	yield* browserOperation("Leave it", () => plan.blur());
	yield* checkEqual((yield* nameShown(plan)).opacity, "1");
	yield* browserOperation("Put it back", () => plan.press("Enter"));
});

/** A plan's name shows on the pointer, the focus and once picked, and moves
 * nothing. */
export const planNames = Effect.fnUntraced(function* (page: Page) {
	yield* openPlans(page);
	const plan = yield* unpickedPlan(page);
	yield* namedOnHover(page, plan);
	yield* namedOnFocus(page, plan);
	yield* namedWhilePicked(plan);
	yield* press(page, "Escape");
});

/** Whether the focused button is clear of the head that stays at the top. */
function clearOfHead() {
	const head = document.querySelector(".list-dialog-head");
	const focused = document.activeElement;
	if (!head || !focused || head.contains(focused)) return true;
	return (
		focused.getBoundingClientRect().top >= head.getBoundingClientRect().bottom
	);
}

const tabBack = Effect.fnUntraced(function* (page: Page) {
	yield* browserOperation("Focus the last plan", () =>
		page.locator(".brand button").last().focus(),
	);
	for (let step = 0; step < 30; step++) {
		yield* press(page, "Shift+Tab");
		const clear = yield* browserRead(Schema.Boolean, "Look at the focus", () =>
			page.evaluate(clearOfHead),
		);
		yield* checkTrue(clear, "The list's head covers the focus");
	}
});

/** Tabbing back up a list in a short window keeps the focus in sight. */
export const listHead = Effect.fnUntraced(function* (page: Page) {
	const size = page.viewportSize() ?? { width: 1152, height: 900 };
	yield* browserOperation("Shorten the window", () =>
		page.setViewportSize({ width: size.width, height: 500 }),
	);
	yield* openPlans(page);
	yield* tabBack(page);
	yield* press(page, "Escape");
	yield* browserOperation("Restore the window", () =>
		page.setViewportSize(size),
	);
});
