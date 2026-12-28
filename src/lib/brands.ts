// The plan list's groups: a vendor's plans under the name they share.

import type { Plan } from "#/domain/model";

/** A plan with its name inside the brand: "Pro" of "Claude Pro". */
export type BrandedPlan = { plan: Plan; short: string };

export type Brand = {
	name: string;
	/** The coding tool its plans are for, unless that only says the name again:
	 * "Codex" for ChatGPT, but none for Copilot. */
	tool: string | null;
	plans: BrandedPlan[];
};

/** How many words the labels all start with, leaving each at least one. */
function sharedWords(labels: readonly string[][]): number {
	const [first] = labels;
	const most = Math.min(...labels.map((words) => words.length - 1));
	const differs = first.findIndex((word, i) =>
		labels.some((words) => words[i] !== word),
	);
	return differs === -1 ? most : Math.min(most, differs);
}

/** A vendor's plans under the words that all their labels start with, or under
 * the vendor's own name when they share none. */
function brandOf(vendor: string, plans: readonly Plan[]): Brand {
	const labels = plans.map((plan) => plan.label.split(" "));
	const shared = sharedWords(labels);
	const name = labels[0].slice(0, shared).join(" ") || vendor;
	return {
		name,
		tool: vendor.startsWith(name) || name.startsWith(vendor) ? null : vendor,
		plans: plans.map((plan, i) => ({
			plan,
			short: labels[i].slice(shared).join(" "),
		})),
	};
}

/** Every plan by brand, A to Z, each brand's cheapest first. */
export function brandsOf(plans: readonly Plan[]): Brand[] {
	const byPrice = [...plans].sort(
		(a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd,
	);
	const brands = [...Map.groupBy(byPrice, (plan) => plan.vendor)].map(
		([vendor, group]) => brandOf(vendor, group),
	);
	return [...brands].sort((a, b) => a.name.localeCompare(b.name, "en"));
}
