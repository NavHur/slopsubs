import type { WeeklyAllowance } from "#/domain/value";

export const capFooting = {
	published: "plan",
	measured: "plan",
	estimated: "estimated",
} as const satisfies Record<WeeklyAllowance["basis"], "plan" | "estimated">;

export type Footing = "api" | (typeof capFooting)[WeeklyAllowance["basis"]];
