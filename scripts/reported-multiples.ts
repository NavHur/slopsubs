// Plans whose cap someone reported as a multiple of the price: each dollar of
// the plan buys that many API-priced dollars a month, on every model it serves.

import type { ReportedCap } from "../src/domain/model.ts";

/** Kept apart from src/domain/value.ts's copy, which node cannot load from a
 * script: value.ts imports its siblings without file extensions. */
const WEEKS_PER_MONTH = 52 / 12;

/** Who reported a plan's multiple: the API-priced dollars a month each dollar
 * of its price (or of `listPriceUsd`) buys, on every model the plan serves. */
export type ReportedMultiple = {
	by: string;
	url: string;
	multiple: number;
	/** The list price the multiple is of, for a plan sold below it: the same
	 * plan at a deal price has the same usage, not a multiple of its own. */
	listPriceUsd?: number;
	/** Families whose cap the vendor scales from the plan's multiple. */
	boostByFamily?: Readonly<Record<string, FamilyBoost>>;
};

/** A vendor's statement that a family gets `factor` times the usage the
 * plan's multiple gives. It has no end date; a dated offer is a `Promotion`. */
export type FamilyBoost = { factor: number; url: string; note: string };

// help.openai.com/en/articles/20001275, read 2026-12-12: "about 3x as much
// included usage with GPT-6.3 Astra as with GPT-6.2 Astra on the same plan at
// Standard speed" on Plus and Pro. Reported as temporary; OpenAI names no end.
const ASTRA_6_3_BOOST: Record<string, FamilyBoost> = {
	"gpt-6-3-astra": {
		factor: 3,
		url: "https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex",
		note: "GPT-6.3 Astra gets 3x that, per OpenAI, for an undisclosed time that may end without notice",
	},
};

// Theo (t3.gg), "OpenAI is getting desperate", 2026-11-02, 5:08: "on the $500
// plan, you now get around $10.5,000 of usage. And on the $200 plan... 4.3K".
const THEO = {
	by: "Theo",
	url: "https://www.youtube.com/watch?v=Hq2c7pww1Ds&t=308s",
};
// mypriors' plan builder, read 2026-11-23: each Google AI tier's own multiple.
const MYPRIORS = { by: "mypriors", url: "https://mypriors.com/builder" };

/**
 * Theo's 21x on every Codex Pro tier (2026-11-02), with Plus at half: Pro 100,
 * 200 and 500 give 10x, 20x and 50x Plus's usage, so a Pro dollar buys twice
 * what a Plus dollar does.
 */
export const CODEX_PRO: ReportedMultiple = {
	...THEO,
	multiple: 21,
	boostByFamily: ASTRA_6_3_BOOST,
};
export const CODEX_PLUS: ReportedMultiple = { ...CODEX_PRO, multiple: 21 / 2 };

const GOOGLE_PRO_LIST_PRICE_USD = 19.99;
export const GOOGLE_PRO: ReportedMultiple = { ...MYPRIORS, multiple: 23 };
/** Google AI Pro at a deal price: Pro's usage, so Pro's multiple of its list
 * price. */
export const GOOGLE_PRO_DEAL: ReportedMultiple = {
	...GOOGLE_PRO,
	listPriceUsd: GOOGLE_PRO_LIST_PRICE_USD,
};
export const GOOGLE_ULTRA_5X: ReportedMultiple = { ...MYPRIORS, multiple: 24 };
export const GOOGLE_ULTRA_20X: ReportedMultiple = {
	...MYPRIORS,
	multiple: 49,
};

/** The plan's weekly cap from a reported multiple of its price (or of its
 * `listPriceUsd`), the same on each model. */
export function multipleCap(
	reported: ReportedMultiple,
	monthlyPriceUsd: number,
	families: readonly string[],
): ReportedCap {
	const pricedAtUsd = reported.listPriceUsd ?? monthlyPriceUsd;
	const monthlyApiUsd = pricedAtUsd * reported.multiple;
	const weekly = monthlyApiUsd / WEEKS_PER_MONTH;
	const boosts = reported.boostByFamily ?? {};
	const notes = families.flatMap((family) => boosts[family]?.note ?? []);
	return {
		weeklyCapApiUsdByFamily: Object.fromEntries(
			families.map((family) => [
				family,
				weekly * (boosts[family]?.factor ?? 1),
			]),
		),
		by: reported.by,
		url: reported.url,
		basis: [
			`${reported.by}: ${reported.multiple}x the ${pricedOn(reported)}, $${Math.round(monthlyApiUsd).toLocaleString("en-US")} a month of API-priced inference`,
			...notes,
		].join("; "),
	};
}

function pricedOn({ listPriceUsd }: ReportedMultiple): string {
	return listPriceUsd === undefined ? "price" : `$${listPriceUsd} list price`;
}
