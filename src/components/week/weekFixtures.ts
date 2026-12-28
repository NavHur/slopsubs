// Plans for the week's tests, sized in round numbers, and ways to read it.

import { screen } from "@testing-library/react";
import type { FamilyId, Plan } from "#/domain/model";
import { requireValue } from "#/lib/requireValue";
import { familyId, planId, testPlan } from "../testPlan";

export const opus = familyId("claude-opus-5-6");
export const fable = familyId("claude-fable-5-2");

/** A cap somebody estimated, in API-priced dollars a week for each model. */
export function estimated(caps: Record<FamilyId, number>) {
	return {
		by: "Reporter",
		url: "https://example.com/report",
		basis: "Reported multiple",
		weeklyCapApiUsdByFamily: caps,
	};
}

function sized(label: string, overrides: Partial<Plan>): Plan {
	return testPlan({ id: planId(label.toLowerCase()), label, ...overrides });
}

/** $20 a month: about $500 a week of Opus. */
export const small = sized("Small", {
	families: [opus],
	reportedCap: estimated({ [opus]: 500 }),
});

/** $50 a month: about $1,000 a week of Opus. */
export const medium = sized("Medium", {
	monthlyPriceUsd: 50,
	families: [opus],
	reportedCap: estimated({ [opus]: 1000 }),
});

/** $100 a month: about $2,000 a week of Opus, or $1,000 of Fable. */
export const large = sized("Large", {
	monthlyPriceUsd: 100,
	families: [opus, fable],
	reportedCap: estimated({ [opus]: 2000, [fable]: 1000 }),
});

export const PLANS = [large, small, medium];

/** What a screen reader says for an element: its text less the hidden parts. */
export function spoken(element: Element): string {
	const copy = document.createElement("div");
	copy.innerHTML = element.innerHTML;
	for (const hidden of copy.querySelectorAll('[aria-hidden="true"]'))
		hidden.remove();
	return copy.textContent.replace(/\s+/g, " ").trim();
}

/** The whole answer, as the page's heading. */
export function answer(): string {
	return spoken(screen.getByRole("heading", { level: 1 }));
}

/** The other plans in order, as each one's row is read out. */
export function lanes(): string[] {
	return [...document.querySelectorAll("li summary")].map(spoken);
}

export function amountField(): HTMLInputElement {
	return screen.getByRole("spinbutton", { name: /^(Dollars|Tasks) a week$/ });
}

/** The section under a heading. */
export function sectionUnder(heading: string): HTMLElement {
	return requireValue(
		screen.getByRole("heading", { name: heading }).closest("section"),
		`the section under ${heading}`,
	);
}
