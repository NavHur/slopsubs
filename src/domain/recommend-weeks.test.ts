import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "./model";
import {
	apiUsd,
	fable,
	max,
	opus,
	pro,
	ranked,
	recommend,
	weighted,
} from "./recommend-test-fixtures";

type Mix = [FamilyId, number][];

describe("the weeks a plan covers", () => {
	it("is the cap over the week, whether the week fits or not", () => {
		const light = ranked(recommend([pro], apiUsd(75, [opus])));
		expect(light.fits[0].weeks).toBeCloseTo(4);
		const heavy = ranked(recommend([pro], apiUsd(600, [opus])));
		expect(heavy.short[0].weeks).toBeCloseTo(0.5);
	});

	it("counts bundled credit once the cap is spent", () => {
		// Fable's half of Max is $300 a week, and $100 a month of credit $23.08.
		const result = ranked(recommend([max], apiUsd(500, [fable])));
		expect(result.short[0].weeks).toBeCloseTo((300 + 1200 / 52) / 500);
	});

	it("is where a mix's shared limit runs out", () => {
		// 60% of the gauge on Opus and 25% on Fable; the credit moves $23.08 of
		// Fable, the smaller cap, out of it.
		const mix: Mix = [
			[opus, 6],
			[fable, 1],
		];
		const result = ranked(recommend([max], weighted(1050, mix)));
		const spared = 1200 / 52 / 600;
		expect(result.fits[0].weeks).toBeCloseTo((1 + spared) / 0.85);
	});
});

const MIXES = {
	"one model": [[fable, 1]],
	"an even mix": [
		[opus, 1],
		[fable, 1],
	],
	"a mix past Fable's share": [
		[opus, 1],
		[fable, 9],
	],
} satisfies Record<string, Mix>;

describe("the most a week can grow and still fit", () => {
	it.each(Object.entries(MIXES))("is the weeks covered, for %s", (_, mix) => {
		const week = 700;
		const result = ranked(recommend([max], weighted(week, mix)));
		const [{ weeks }] = [...result.fits, ...result.short];
		const just = weighted(week * weeks * (1 - 1e-6), mix);
		expect(ranked(recommend([max], just)).fits).toHaveLength(1);
		const past = weighted(week * weeks * (1 + 1e-6), mix);
		expect(ranked(recommend([max], past)).short).toHaveLength(1);
	});
});
