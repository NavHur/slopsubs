import type { PlanCapacity } from "#/domain/capacity";
import type { Promotion } from "#/domain/model";
import type { PlanValue } from "#/domain/value";

type KnownCapacity = Exclude<PlanCapacity, { kind: "unmeasured" }>;
export type ValuedPlan = PlanValue & { capacity: KnownCapacity };

export function isValued(value: PlanValue): value is ValuedPlan {
	return value.capacity.kind !== "unmeasured";
}

/** A promotion that raises a plan's caps. */
export type UsagePromotion = Required<Promotion>;
