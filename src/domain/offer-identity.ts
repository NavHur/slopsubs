import type { Promotion } from "./model.ts";

/** Equal for promotions that are one offer, such as one repeated across models. */
export function offerIdentity({
	url,
	summary,
	endsOn,
	usageFactor,
}: Promotion): string {
	return JSON.stringify([url, summary, endsOn, usageFactor]);
}
