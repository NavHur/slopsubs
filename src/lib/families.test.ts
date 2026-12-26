import { describe, expect, it } from "vite-plus/test";
import { frontier, plans } from "#/data";
import { familyId } from "#/domain/test-ids";
import {
	COVERED_FAMILIES,
	FRONTIER_FAMILIES,
	frontierTier,
	NOTABLE_FAMILIES,
} from "./families";

describe("the covered model lists", () => {
	it("lists every family a plan covers once", () => {
		const covered = new Set(plans.flatMap((p) => p.families));
		expect(COVERED_FAMILIES).toHaveLength(covered.size);
		expect(new Set(COVERED_FAMILIES)).toEqual(covered);
	});

	it("puts frontier families first, in dataset order, then the notable ones", () => {
		const covered = new Set<string>(COVERED_FAMILIES);
		expect(FRONTIER_FAMILIES).toEqual(
			Object.keys(frontier).filter((key) => covered.has(key)),
		);
		expect(COVERED_FAMILIES).toEqual([
			...FRONTIER_FAMILIES,
			...NOTABLE_FAMILIES,
		]);
	});

	it("splits covered families into frontier and notable by tier", () => {
		expect(FRONTIER_FAMILIES).toContain(familyId("claude-opus-5-6"));
		expect(NOTABLE_FAMILIES).toContain(familyId("kimi-k3"));
		expect(FRONTIER_FAMILIES.every((f) => frontierTier(f) !== null)).toBe(true);
		expect(NOTABLE_FAMILIES.every((f) => frontierTier(f) === null)).toBe(true);
	});
});
