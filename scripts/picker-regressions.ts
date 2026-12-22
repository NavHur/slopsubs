import type { Page } from "playwright-core";
import {
	CLEARANCE_TOLERANCE_PX,
	EDGE_SLACK_PX,
	FADE_PX,
	readLinkClearance,
} from "./link-clearance.ts";

async function reverseTab(page: Page, tab: string, selector: string) {
	const aside = page.locator("aside");
	await aside.getByRole("tab", { name: tab }).click();
	const controls = aside.locator(selector);
	await controls.last().focus();
	for (let remaining = await controls.count(); remaining > 0; remaining--) {
		const visible = await aside.evaluate(
			(panel) =>
				(document.activeElement?.getBoundingClientRect().bottom ?? 0) >
				(panel.firstElementChild?.getBoundingClientRect().bottom ?? 0),
		);
		if (!visible) throw new Error(tab + " focus hidden behind tabs");
		await page.keyboard.press("Shift+Tab");
	}
}

async function chipEdges(page: Page) {
	const list = page.getByRole("list", { name: "Selected plans" });
	const right = list
		.locator("../..")
		.getByRole("button", { name: "Scroll right" });
	await right.waitFor();
	await list.getByRole("button").first().click();
	await right.waitFor({ state: "detached" });
	await page.locator("#plans input:not(:checked)").first().check();
	await right.click();
	await right.waitFor({ state: "detached" });
	await page.locator("#plans input:not(:checked)").last().check();
	await right.waitFor();
}

export async function pickerRegressions(page: Page, origin: string) {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(origin, { waitUntil: "networkidle" });
	await chipEdges(page);
	await reverseTab(page, "Plans", "#plans input, #plans a:visible");
	await reverseTab(page, "Models", "button[aria-pressed]:visible");
	await page.setViewportSize({ width: 620, height: 844 });
	await page.goto(origin + "?chart=ranked-cost", { waitUntil: "networkidle" });
	const current = page.locator('nav [aria-current][href*="ranked-cost"]');
	await current.waitFor();
	await page.setViewportSize({ width: 390, height: 844 });
	await page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			),
	);
	await current.waitFor();
	const clearance = await page.evaluate(readLinkClearance, {
		nav: 'nav[aria-label="Charts"]',
		fadePx: FADE_PX,
		slackPx: EDGE_SLACK_PX,
	});
	if (clearance < -CLEARANCE_TOLERANCE_PX)
		throw new Error("Current section hidden after resize");
}
