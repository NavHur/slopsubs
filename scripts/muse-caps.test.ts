import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import plansJson from "../src/data/plans.json";
import { OUR_GAUGE_READINGS } from "../src/domain/enums.ts";
import { MUSE_EVERYDAY, type GaugeReading } from "./muse-caps.ts";

/** $1.79 of list-priced usage moved the weekly gauge 28 points. */
const EMBER_1_1_WEEK = (1.79 * 100) / 28;

describe("MUSE_EVERYDAY", () => {
	it("requires a single gauge and percentage in each reading", () => {
		expectTypeOf<{
			runs: number;
			listUsdPerRun: number;
			windowPercent: number;
			weeklyPercent: number;
		}>().not.toExtend<GaugeReading>();
	});

	const caps = MUSE_EVERYDAY.cap.weeklyCapApiUsdByFamily;

	it("is a reading off our own gauge", () => {
		expect(MUSE_EVERYDAY.cap.by).toBe(OUR_GAUGE_READINGS);
	});

	it.each([
		["muse-wonder", 16],
		["muse-spark-1-3", 75],
		["muse-ember", 4],
		["muse-ember-1-1", EMBER_1_1_WEEK],
	])("caps a week of %s at $%f of list price", (family, usd) => {
		expect(caps[family]).toBeCloseTo(usd);
	});
});

describe("the shipped Muse Code plans", () => {
	const FAMILIES = [
		"muse-wonder",
		"muse-spark-1-3",
		"muse-ember",
		"muse-ember-1-1",
	];

	it.each([
		["muse-code-everyday", "Everyday's", [16, 75, 4, EMBER_1_1_WEEK]],
		["muse-code-high", "5x Everyday's", [80, 375, 20, 5 * EMBER_1_1_WEEK]],
		["muse-code-power", "20x Everyday's", [320, 1500, 80, 20 * EMBER_1_1_WEEK]],
		[
			"muse-code-maximum",
			"80x Everyday's",
			[1280, 6000, 320, 80 * EMBER_1_1_WEEK],
		],
	])("%s: weekly caps are %s", (id, _multiple, expected) => {
		const caps = plansJson.find((p) => p.id === id)?.reportedCap
			?.weeklyCapApiUsdByFamily;
		expect(caps).toBeDefined();
		FAMILIES.forEach((family, i) =>
			expect(caps?.[family as keyof typeof caps]).toBeCloseTo(expected[i]),
		);
	});
});
