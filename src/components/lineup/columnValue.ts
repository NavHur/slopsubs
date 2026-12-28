import type { PlanValue } from "#/domain/value";
import type { Column } from "#/lib/lineup";
import { requireValue } from "#/lib/requireValue";
import type { Comparison } from "../page/useComparison";

/** What a column's plan gives for its price, which every plan has a value for. */
export function valueOf(
	{ values }: Pick<Comparison, "values">,
	{ plan: { id } }: Column,
): PlanValue {
	return requireValue(
		values.find(({ plan }) => plan.id === id),
		`the value of ${id}`,
	);
}
