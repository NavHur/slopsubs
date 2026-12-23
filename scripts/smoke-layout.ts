// Layout checks on the built home page at each viewport.

import { Effect, Schema } from "effect";
import type { Locator, Page } from "playwright-core";
import plans from "../src/data/plans.json" with { type: "json" };
import { PINNABLE_CHARTS } from "../src/lib/pinnable-charts.ts";
import {
	browserOperation,
	browserRead,
	checkDeepEqual,
	checkEqual,
	checkTrue,
} from "./effects/browser.ts";
import { VIEWPORTS } from "./page-session.ts";
import { headerFailures, offCentreResultItems } from "./smoke-page-checks.ts";

/** Each chart section's link sits on its title's row, so no header spends
 * a row of its own on it at any width. */
export const sectionHeaders = Effect.fnUntraced(function* (page: Page) {
	for (const id of PINNABLE_CHARTS) {
		const stray = yield* browserRead(
			Schema.Array(Schema.String),
			"Check section header rows",
			() => page.evaluate(headerFailures, id),
		);
		yield* checkDeepEqual(stray, []);
	}
});

/** The quiz result's summary, "Change answers" and chart action sit
 * centred on one another wherever they share a line. At desktop width all
 * three must sit on one row. */
export const quizResultRow = Effect.fnUntraced(function* (
	page: Page,
	origin: string,
	width: number,
) {
	const url = new URL(origin);
	url.searchParams.set("fit", "{}");
	yield* browserOperation("Load quiz result", () =>
		page.goto(url.href, { waitUntil: "networkidle" }),
	);
	const change = page
		.locator("#plan-fit")
		.getByRole("button", { name: "Change answers" });
	yield* browserOperation("waitFor", () => change.waitFor());
	const offCentre = yield* browserRead(
		Schema.Array(Schema.String),
		"Check quiz result row",
		() =>
			change.evaluate(offCentreResultItems, {
				layout: width === VIEWPORTS.desktop.width ? "single-row" : "wrapping",
			} as const),
	);
	yield* checkDeepEqual(offCentre, []);
});

const loadCrowdedChart = Effect.fnUntraced(function* (
	page: Page,
	origin: string,
) {
	const url = new URL(origin);
	url.searchParams.set("labels", "true");
	url.searchParams.set("plans", JSON.stringify(plans.map((plan) => plan.id)));
	const families = new Set(plans.flatMap((plan) => plan.families));
	url.searchParams.set("families", JSON.stringify([...families]));
	url.searchParams.set("hideReasoning", "[]");
	yield* browserOperation("Load crowded chart", () =>
		page.goto(url.href, { waitUntil: "networkidle" }),
	);
});

function clearsTradeoffs(last: Locator) {
	return browserRead(Schema.Boolean, "Check legend clearance", () =>
		last.evaluate((button) => {
			const next = document.querySelector("#tradeoffs");
			return (
				next !== null &&
				button.getBoundingClientRect().bottom <=
					next.getBoundingClientRect().top
			);
		}),
	);
}

const checkPins = Effect.fnUntraced(function* (last: Locator) {
	function pressed() {
		return browserRead(Schema.String, "Read legend pin", () =>
			last.getAttribute("aria-pressed"),
		);
	}
	yield* checkEqual(yield* pressed(), "false");
	yield* browserOperation("Pin final model", () => last.click());
	yield* checkEqual(yield* pressed(), "true");
});

export const crowdedLegend = Effect.fnUntraced(function* (
	page: Page,
	origin: string,
) {
	yield* loadCrowdedChart(page, origin);
	const last = page.locator("#cost-vs-score [data-model-legend] button").last();
	yield* browserOperation("Scroll to final model", () =>
		last.scrollIntoViewIfNeeded(),
	);
	const clear = yield* clearsTradeoffs(last);
	yield* checkTrue(clear, "Tradeoffs overlaps the last legend row");
	yield* checkPins(last);
});
