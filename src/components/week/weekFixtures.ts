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

/** $200 a month: about $4,000 a week of it, or $2,000 of the rarer one. */
export const huge = sized("Huge", 4000, {
	monthlyPriceUsd: 200,
	families: [...run, rarer],
	reportedCap: estimated({ ...caps(4000), [rarer]: 2000 }),
});

/** As many as the page compares by itself, so it picks them all. */
export const PLANS = [large, small, medium];

/** What a screen reader says for an element: its text less the hidden parts. */
export function spoken(element: Element): string {
	const copy = document.createElement("div");
	copy.innerHTML = element.innerHTML;
	for (const hidden of copy.querySelectorAll('[aria-hidden="true"]'))
		hidden.remove();
	return copy.textContent.replace(/\s+/g, " ").trim();
}

/** What the page says of the compared plans: its title. */
export function title(): string {
	return spoken(screen.getByRole("heading", { level: 1 }));
}

/** The title and every line under it. */
export function answer(): string {
	const lines = document.querySelectorAll(".answer > :is(h1, p)");
	return [...lines].map(spoken).join(" ");
}

/** The compared plans left to right, and what stands beside them. */
export function columnNames(): string[] {
	return [...document.querySelectorAll(".column h2")].map(spoken);
}

/** What is compared under this name, from its box to its buttons. */
export function column(name: string): HTMLElement {
	const heading = [...document.querySelectorAll(".column h2")].find(
		(each) => spoken(each) === name,
	);
	return requireValue(heading?.closest("li"), `the column of ${name}`);
}

/** How a compared plan does on the week. */
export function verdict(name: string): string {
	const line = column(name).querySelector(".column-verdict");
	return spoken(requireValue(line, `the verdict on ${name}`));
}

/** The name of whatever the title gives the price of. */
export function namedColumn(): string | undefined {
	return columnNames().find((name) =>
		column(name).querySelector(".price-tag.label"),
	);
}

/** Picks an option of a select. */
export function choose(name: string, option: string): void {
	const select = screen.getByRole("combobox", { name });
	const { value } = screen.getByRole<HTMLOptionElement>("option", {
		name: option,
	});
	fireEvent.change(select, { target: { value } });
}

/** A button by what it says; null while there is none. */
export function findButton(name: string): HTMLButtonElement | null {
	const buttons = [...document.querySelectorAll("button")];
	return buttons.find((each) => spoken(each) === name) ?? null;
}

export function button(name: string): HTMLButtonElement {
	return requireValue(findButton(name), `the button ${name}`);
}

/** Opens the list of plans or models from the phone's bar, which a test's page
 * always has. */
export function openList(list: "plans" | "models"): HTMLElement {
	const opener = screen
		.getAllByRole("button")
		.find((each) => spoken(each).startsWith(`Choose ${list} `));
	fireEvent.click(requireValue(opener, `the button for the ${list}`));
	return screen.getByRole("dialog");
}

export function isPressed(name: string): boolean {
	return button(name).getAttribute("aria-pressed") === "true";
}

export function amountField(): HTMLInputElement {
	return screen.getByRole("spinbutton", { name: /^(Dollars|Tasks) a week$/ });
}
