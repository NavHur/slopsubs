// Plans for the week's tests, sized in round numbers, and ways to read it.

import { fireEvent, screen } from "@testing-library/react";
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

/** What the answer's box is called: "Small holds your week". */
export function boxTitle(): string {
	return spoken(screen.getByRole("heading", { level: 1 }));
}

/** The week, its answer's box and the words under them. */
export function answerSection(): HTMLElement {
	const heading = screen.getByRole("heading", { level: 1 });
	return requireValue(heading.closest("section"), "the answer's section");
}

/** The whole answer, in the sentence under its box. */
export function answer(): string {
	const sentence = answerSection().querySelector(".band p:not(.label)");
	return spoken(requireValue(sentence, "the answer's sentence"));
}

function shelfButtons(): HTMLButtonElement[] {
	return [...document.querySelectorAll<HTMLButtonElement>("li > button")];
}

/** The plans on the shelves in order, as each one's button is read out. */
export function shelved(): string[] {
	return shelfButtons().map(spoken);
}

export function shelfButton(plan: string): HTMLButtonElement {
	const button = shelfButtons().find((each) =>
		spoken(each).includes(` a month, ${plan}, `),
	);
	return requireValue(button, `the box of ${plan}`);
}

/** Picks an option of one of the sentence's words. */
export function choose(name: string, option: string): void {
	const select = screen.getByRole("combobox", { name });
	const { value } = screen.getByRole<HTMLOptionElement>("option", {
		name: option,
	});
	fireEvent.change(select, { target: { value } });
}

export function amountField(): HTMLInputElement {
	return screen.getByRole("spinbutton", { name: /^(Dollars|Tasks) a week$/ });
}
