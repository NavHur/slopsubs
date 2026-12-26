import { describe, expect, it } from "vite-plus/test";
import { frontier, plans } from "#/data";
import { familyId } from "#/domain/test-ids";
import {
	COVERED_FAMILIES,
	FRONTIER_FAMILIES,
	frontierTier,
	NOTABLE_FAMILIES,
	MODEL_COLORS,
	familyColor,
	modelColors,
} from "./families";

describe("the covered model lists", () => {
	const covered = new Set(plans.flatMap((p) => p.families));

	it("lists every family a plan covers once", () => {
		expect(COVERED_FAMILIES).toHaveLength(covered.size);
		expect(new Set(COVERED_FAMILIES)).toEqual(covered);
	});

	it("puts frontier families first, in dataset order, then the notable ones", () => {
		const coveredKeys = new Set<string>(covered);
		expect(FRONTIER_FAMILIES).toEqual(
			Object.keys(frontier).filter((key) => coveredKeys.has(key)),
		);
		expect(NOTABLE_FAMILIES).toEqual(
			[...covered].filter((family) => !Object.hasOwn(frontier, family)),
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

describe("the colors of the models shown", () => {
	const everyColorOnce = COVERED_FAMILIES.slice(0, MODEL_COLORS.length);

	it("are each model's own while no two share one", () => {
		const colorOf = modelColors(everyColorOnce);
		expect(everyColorOnce.map(colorOf)).toEqual(
			everyColorOnce.map(familyColor),
		);
	});

	it("give a later model the first free color when its own is taken", () => {
		const [first] = COVERED_FAMILIES;
		const namesake = COVERED_FAMILIES[MODEL_COLORS.length];
		expect(familyColor(namesake)).toBe(familyColor(first));
		const colorOf = modelColors([namesake, first]);
		expect(colorOf(first)).toBe(familyColor(first));
		expect(colorOf(namesake)).toBe(MODEL_COLORS[1]);
	});

	it("tell any twelve shown models apart", () => {
		const last = COVERED_FAMILIES.slice(-MODEL_COLORS.length);
		expect(new Set(last.map(modelColors(last))).size).toBe(last.length);
	});
});
