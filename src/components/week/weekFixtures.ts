// Plans for the week's tests, sized in round numbers, and ways to read it.

import { fireEvent, screen } from "@testing-library/react";
import type { FamilyId, Plan } from "#/domain/model";
import {
	COVERED_FAMILIES,
	familyName,
	FRONTIER_FAMILIES,
} from "#/lib/families";
import { ANY_FAMILIES, defaultFamily } from "#/lib/fit";
import { requireValue } from "#/lib/requireValue";
import { planId, testPlan } from "../testPlan";

/** The model of a week that names none, whichever the data has. */
export const usual = defaultFamily(COVERED_FAMILIES);
/** Another, which only the largest plan here runs. */
export const rarer = requireValue(
	FRONTIER_FAMILIES.find((f) => f !== usual && !ANY_FAMILIES.includes(f)),
	"a second model",
);
/** Their names on the page. */
export const USUAL = familyName(usual);
export const RARER = familyName(rarer);

/** What every plan here runs: the usual model, and one for "any flagship"
 * while the usual one isn't a flagship. */
const [flagship = usual] = ANY_FAMILIES;
const run = ANY_FAMILIES.includes(usual) ? [usual] : [usual, flagship];

/** A cap somebody estimated, in API-priced dollars a week for each model. */
export function estimated(weeklyCaps: Record<FamilyId, number>) {
	return {
		by: "Reporter",
		url: "https://example.com/report",
		basis: "Reported multiple",
		weeklyCapApiUsdByFamily: weeklyCaps,
	};
}

/** A plan with an estimated cap of so many dollars a week. */
function sized(
	label: string,
	weeklyUsd: number,
	overrides: Partial<Plan> = {},
): Plan {
	return testPlan({
		id: planId(label.toLowerCase()),
		label,
		families: run,
		reportedCap: estimated(caps(weeklyUsd)),
		...overrides,
	});
}

function caps(weeklyUsd: number): Record<FamilyId, number> {
	return Object.fromEntries(run.map((family) => [family, weeklyUsd]));
}

/** $20 a month: about $500 a week of the usual model. */
export const small = sized("Small", 500);

/** $50 a month: about $1,000 a week of it. */
export const medium = sized("Medium", 1000, { monthlyPriceUsd: 50 });

/** $100 a month: about $2,000 a week of it, or $1,000 of the rarer one. */
export const large = sized("Large", 2000, {
	monthlyPriceUsd: 100,
	families: [...run, rarer],
	reportedCap: estimated({ ...caps(2000), [rarer]: 1000 }),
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
