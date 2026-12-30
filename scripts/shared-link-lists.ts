// What check-shared-links reads in the lists of plans and models.

import { Effect } from "effect";
import type { Page } from "playwright-core";
import { browserOperation } from "./effects/browser.ts";
import type { SharedLink } from "./shared-links.ts";

/** Whether a button is on in one of the lists, which it opens and closes. */
const isOnInList = Effect.fnUntraced(function* (
	page: Page,
	opener: RegExp,
	name: string,
) {
	const list = page.getByRole("dialog");
	yield* browserOperation(`Open the list for ${name}`, () =>
		page.getByRole("button", { name: opener }).first().click(),
	);
	const pressed = yield* browserOperation(`Read ${name}`, () =>
		list
			.getByRole("button", { name, exact: true })
			.first()
			.getAttribute("aria-pressed"),
	);
	yield* browserOperation("Close the list", () =>
		list.getByRole("button", { name: "Done" }).click(),
	);
	return pressed === "true";
});

/** What the lists of plans and models have on that they shouldn't, or off. */
export const listProblems = Effect.fnUntraced(function* (
	page: Page,
	{ picksPlans, pickedModel }: SharedLink,
) {
	const problems: string[] = [];
	if (
		picksPlans !== undefined &&
		(yield* isOnInList(page, /^Choose plans/, "Pick for me")) !== picksPlans
	)
		problems.push(`"Pick for me" is not ${picksPlans}`);
	if (
		pickedModel !== undefined &&
		!(yield* isOnInList(page, /^Choose models/, pickedModel))
	)
		problems.push(`${pickedModel} is not picked`);
	return problems;
});
