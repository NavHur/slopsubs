// A price in large type: its dollars, and its cents raised beside them.

import { displayEms } from "./typeWidths";

/** A price's dollars, its two cents, and the star that may follow them. An
 * amount with more decimals isn't split: raised, they would read as cents. */
const PRICE = /^(\$[\d,]+)(?:\.(\d\d))?(\*?)$/;

type PriceParts = {
	dollars: string;
	/** Its cents and its star, if it has them. */
	raised: string;
};

export function priceParts(amount: string): PriceParts {
	const [, dollars = amount, cents = "", star = ""] = PRICE.exec(amount) ?? [];
	return { dollars, raised: cents + star };
}

/** The ems a price takes on one line, its raised part at half the size. */
export function priceEms(amount: string): number {
	const { dollars, raised } = priceParts(amount);
	return displayEms(dollars) + displayEms(raised) / 2;
}
