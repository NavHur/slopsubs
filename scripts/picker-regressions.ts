import type { Locator, Page } from "playwright-core";
import plans from "../src/data/plans.json" with { type: "json" };
import {
	CLEARANCE_TOLERANCE_PX,
	EDGE_SLACK_PX,
	FADE_PX,
	readLinkClearance,
} from "./link-clearance.ts";

/** Sub-pixel rounding allowed around a focus ring. */
const RING_TOLERANCE_PX = 0.5;

/** Shift+Tabs back through `controls`, one press each, checking each stays
 * below the tabs. */
async function tabBack(
	page: Page,
	tab: string,
	remaining: number,
): Promise<void> {
	if (remaining <= 0) return;
	const visible = await page
		.locator("aside")
		.evaluate(
			(panel) =>
				(document.activeElement?.getBoundingClientRect().bottom ?? 0) >
				(panel.firstElementChild?.getBoundingClientRect().bottom ?? 0),
		);
	if (!visible) throw new Error(`${tab} focus hidden behind tabs`);
	await page.keyboard.press("Shift+Tab");
	await tabBack(page, tab, remaining - 1);
}

async function reverseTab(page: Page, tab: string, selector: string) {
	const aside = page.locator("aside");
	await aside.getByRole("tab", { name: tab }).click();
	const controls = aside.locator(selector);
	await controls.last().focus();
	await tabBack(page, tab, await controls.count());
}

/** How far the chips' row can still scroll right. */
function hiddenRight(row: Locator) {
	return row.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft);
}

/** Waits until the right arrow shows exactly when the row hides content. */
async function arrowMatchesOverflow(page: Page, row: Locator) {
	await page.waitForFunction(
		({ el, slackPx }) => {
			if (!el) return false;
			const hidden = el.scrollWidth - el.clientWidth - el.scrollLeft;
			const arrow = el.parentElement?.querySelector(
				'[aria-label="Scroll right"]',
			);
			return Boolean(arrow) === hidden > slackPx;
		},
		{ el: await row.elementHandle(), slackPx: EDGE_SLACK_PX },
	);
}

/** How far the focused chip's outline reaches past the row, in pixels. */
async function focusRingSpill(row: Locator) {
	const chip = row.locator("button:focus-visible");
	const ring = await chip.evaluate((el) => {
		const style = getComputedStyle(el);
		const grow =
			Number.parseFloat(style.outlineOffset) +
			Number.parseFloat(style.outlineWidth);
		const { top, right, bottom, left } = el.getBoundingClientRect();
		return { line: style.outlineStyle, grow, top, right, bottom, left };
	});
	if (ring.line === "none") throw new Error("Focused chip has no outline");
	const box = await row.evaluate((el) => {
		const { top, right, bottom, left } = el.getBoundingClientRect();
		return { top, right, bottom, left };
	});
	return (
		ring.grow +
		Math.max(
			box.top - ring.top,
			ring.bottom - box.bottom,
			box.left - ring.left,
			ring.right - box.right,
		)
	);
}

async function focusRingInside(row: Locator) {
	const spill = await focusRingSpill(row);
	if (spill > RING_TOLERANCE_PX)
		throw new Error(`Chip focus ring spills ${spill}px`);
}

/** How much of a chip shows at the row's edge before focus reaches it. */
const SLIVER_PX = 8;

/** Scrolls the row so only a sliver of the chip shows at one edge. */
async function leaveSliver(chip: Locator, edge: "left" | "right") {
	await chip.evaluate(
		(el: HTMLElement, { side, sliverPx }) => {
			const row = el.closest("ul")?.parentElement;
			if (!row) throw new Error("Chip is outside its row");
			const left =
				side === "right"
					? el.offsetLeft + sliverPx - row.clientWidth
					: el.offsetLeft + el.offsetWidth - sliverPx;
			row.scrollTo({ left });
		},
		{ side: edge, sliverPx: SLIVER_PX },
	);
}

/**
 * Tabs onto the last and then the first chip, so `:focus-visible` applies.
 * Each starts partly in view: Chromium does not scroll such a chip itself.
 */
async function chipFocusRings(page: Page, row: Locator) {
	const chips = row.getByRole("button");
	await chips.nth(-2).focus();
	await leaveSliver(chips.last(), "right");
	await page.keyboard.press("Tab");
	await focusRingInside(row);
	await chips.nth(1).focus();
	await leaveSliver(chips.first(), "left");
	await page.keyboard.press("Shift+Tab");
	await focusRingInside(row);
}

/** Waits for layout, and the observers it wakes, to have run. */
function twoFrames(page: Page) {
	return page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			),
	);
}

/** Removes a chip from the keyboard while it is mostly past the left edge, so
 * the chip that takes focus moves into its place. */
async function chipRemovalRing(page: Page, row: Locator) {
	const chip = row.getByRole("button").nth(3);
	await chip.focus();
	await leaveSliver(chip, "left");
	const count = await row.getByRole("button").count();
	await page.keyboard.press("Enter");
	await row
		.getByRole("button")
		.nth(count - 1)
		.waitFor({ state: "detached" });
	await twoFrames(page);
	await focusRingInside(row);
}

/** Clicks the right arrow until the row hides nothing more. */
async function arrowToEnd(
	page: Page,
	row: Locator,
	right: Locator,
): Promise<void> {
	if ((await hiddenRight(row)) <= EDGE_SLACK_PX) {
		await right.waitFor({ state: "detached" });
		return;
	}
	const scrolled = row.evaluate(
		(el) =>
			new Promise<void>((resolve) =>
				el.addEventListener("scrollend", () => resolve(), { once: true }),
			),
	);
	await right.click();
	await scrolled;
	await arrowMatchesOverflow(page, row);
	await arrowToEnd(page, row, right);
}

/** Loads the page with every plan picked and waits for the row to overflow. */
async function overflowingChips(page: Page, origin: string) {
	const url = new URL(origin);
	url.searchParams.set("plans", JSON.stringify(plans.map((plan) => plan.id)));
	await page.goto(url.href, { waitUntil: "networkidle" });
	const list = page.getByRole("list", { name: "Selected plans" });
	const row = list.locator("..");
	const right = row.locator("..").getByRole("button", { name: "Scroll right" });
	await list
		.getByRole("button")
		.nth(plans.length - 1)
		.waitFor();
	await right.waitFor();
	if ((await hiddenRight(row)) <= (await row.evaluate((el) => el.clientWidth)))
		throw new Error("Selected plans do not overflow by a wide margin");
	return { row, right };
}

/** The arrow returns when an unpicked plan is picked again. */
async function arrowTracksPicks(page: Page, row: Locator, right: Locator) {
	const box = page.locator("#plans input").first();
	await box.uncheck();
	await arrowMatchesOverflow(page, row);
	await box.check();
	await right.waitFor();
	await arrowMatchesOverflow(page, row);
}

async function chipEdges(page: Page, origin: string) {
	const { row, right } = await overflowingChips(page, origin);
	await chipFocusRings(page, row);
	await chipRemovalRing(page, row);
	await arrowToEnd(page, row, right);
	await arrowTracksPicks(page, row, right);
}

/** The current section's link stays clear of the fades across a resize. */
async function linkStaysClearOnResize(page: Page, origin: string) {
	await page.setViewportSize({ width: 620, height: 844 });
	await page.goto(`${origin}?chart=ranked-cost`, { waitUntil: "networkidle" });
	const current = page.locator('nav [aria-current][href*="ranked-cost"]');
	await current.waitFor();
	await page.setViewportSize({ width: 390, height: 844 });
	await twoFrames(page);
	await current.waitFor();
	const clearance = await page.evaluate(readLinkClearance, {
		nav: 'nav[aria-label="Charts"]',
		fadePx: FADE_PX,
		slackPx: EDGE_SLACK_PX,
	});
	if (clearance < -CLEARANCE_TOLERANCE_PX)
		throw new Error("Current section hidden after resize");
}

export async function pickerRegressions(page: Page, origin: string) {
	await page.setViewportSize({ width: 1280, height: 800 });
	await chipEdges(page, origin);
	await reverseTab(page, "Plans", "#plans input, #plans a:visible");
	await reverseTab(page, "Models", "button[aria-pressed]:visible");
	await linkStaysClearOnResize(page, origin);
}
