// What is known of a plan's size besides where it was read: how much it gives
// for its price, and how much of it was measured.

import type { PlanValue } from "#/domain/value";
import { formatMultiple } from "./format";
import { aboutIf } from "./verdictCopy";

/** What a plan gives for its price once all of it is used, over every model it
 * runs: "Filled up, it gives about 34–149× its price in API usage, depending
 * on the model." Null when nobody knows its size. */
export function multipleLine({ families }: PlanValue): string | null {
	const values = [...families.values()];
	if (values.length === 0) return null;
	const multiples = values.map(({ valueMultiple }) => valueMultiple);
	const low = formatMultiple(Math.min(...multiples));
	const high = formatMultiple(Math.max(...multiples));
	const about = aboutIf(values[0].allowance.basis);
	return low === high
		? `Filled up, it gives ${about}${low} its price in API usage.`
		: `Filled up, it gives ${about}${low.replace("×", "")}–${high} its price in API usage, depending on the model.`;
}

/** How much of the plan's limit our own samples saw; null without any. */
export function samplesLine({ capacity }: PlanValue): string | null {
	if (capacity.kind !== "measured") return null;
	const { sampleCount, gaugePercentObserved } = capacity;
	return `Our samples (${sampleCount}) cover ${gaugePercentObserved.toFixed(0)}% of the weekly gauge.`;
}
