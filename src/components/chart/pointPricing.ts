import { usagePromotionsOn, type ValuePoint } from "#/domain/value";

/** How a point is paid for: "Claude Pro, estimated cap", or, for one at API
 * prices, what `api` calls that. */
export function pricedOn({ pricing }: ValuePoint, api: string): string {
	return pricing.kind === "api"
		? api
		: `${pricing.plan.label}, ${pricing.allowance.basis} cap`;
}

/** What a plan point's marker and its chart's notes show, for the name a
 * screen reader gives it: how its cap is known, and any promotion counted. */
export function capNotes({ benchmark, pricing }: ValuePoint): string[] {
	if (pricing.kind === "api") return [];
	const { plan, allowance } = pricing;
	const promoted = usagePromotionsOn(plan, [benchmark.family]).length > 0;
	return [`${allowance.basis} cap`, ...(promoted ? ["usage promotion"] : [])];
}
