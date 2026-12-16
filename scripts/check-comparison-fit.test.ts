import { Effect } from "effect";
import type { Page } from "playwright-core";
import { expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { checkPlanTargets } from "./check-comparison-fit.ts";

it("still rejects short plan links when every cap is known", async () => {
	const plan = plans.find(
		(plan) => plan.publishedAllowance || plan.reportedCap,
	);
	if (!plan) throw new Error("Expected a known cap");
	const link = {
		getBoundingClientRect: () => ({ height: 23 }),
		textContent: "Plan link",
	};
	const panel = {
		locator: (selector: string) => {
			expect(selector).toBe("a, summary");
			return {
				first: () => ({ waitFor: async () => {} }),
				evaluateAll: (read: (nodes: (typeof link)[]) => unknown) =>
					read([link]),
			};
		},
	};
	const page = { getByRole: () => panel } as unknown as Page;
	await expect(
		Effect.runPromise(checkPlanTargets(page, [plan])),
	).rejects.toThrow(/Plan link/);
});
