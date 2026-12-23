import { describe, expect, it } from "vite-plus/test";
import plansJson from "../src/data/plans.json";
import { OUR_GAUGE_READINGS } from "../src/domain/enums.ts";
import { familyId } from "../src/domain/test-ids.ts";
import { MUSE_EVERYDAY } from "./muse-caps.ts";

/** research/plans.md documents a week of Ember 1.1 as about $6.39 of list price. */
const EMBER_1_1_WEEK = 6.39;
const CENT_PRECISION = 2;

describe("MUSE_EVERYDAY", () => {
	const caps = MUSE_EVERYDAY.cap.weeklyCapApiUsdByFamily;

	it("is a reading off our own gauge", () => {
		expect(MUSE_EVERYDAY.cap.by).toBe(OUR_GAUGE_READINGS);
	});

	it.each([
		["muse-wonder", 16],
		["muse-spark-1-3", 75],
		["muse-ember", 4],
	])("caps a week of %s at $%f of list price", (family, usd) => {
		expect(caps[familyId(family)]).toBeCloseTo(usd);
	});

	it("caps a week of muse-ember-1-1 at about $6.39 of list price", () => {
		expect(caps[familyId("muse-ember-1-1")]).toBeCloseTo(
			EMBER_1_1_WEEK,
			CENT_PRECISION,
		);
	});
});

describe("the shipped Muse Code plans", () => {
	const FAMILIES = ["muse-wonder", "muse-spark-1-3", "muse-ember"] as const;

	it.each([
		["muse-code-everyday", "Everyday's", 1, [16, 75, 4]],
		["muse-code-high", "5x Everyday's", 5, [80, 375, 20]],
		["muse-code-power", "20x Everyday's", 20, [320, 1500, 80]],
		["muse-code-maximum", "80x Everyday's", 80, [1280, 6000, 320]],
	])("%s: weekly caps are %s", (id, _label, multiple, expected) => {
		const caps = plansJson.find((p) => p.id === id)?.reportedCap
			?.weeklyCapApiUsdByFamily;
		expect(caps).toBeDefined();
		for (const [i, family] of FAMILIES.entries())
			expect(caps?.[familyId(family)]).toBeCloseTo(expected[i]);
		expect((caps?.[familyId("muse-ember-1-1")] ?? 0) / multiple).toBeCloseTo(
			EMBER_1_1_WEEK,
			CENT_PRECISION,
		);
	});
});
