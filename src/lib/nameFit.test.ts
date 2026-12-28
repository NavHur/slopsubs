import { describe, expect, it } from "vite-plus/test";
import { nameFit } from "./nameFit";

describe("nameFit", () => {
	it("widens a short name and narrows a long one at the full size", () => {
		const short = nameFit("Claude Pro", 8);
		expect(short).toMatchObject({ size: 1, spread: false });
		expect(short.stretch).toBeGreaterThan(100);
		const long = nameFit("Google AI Pro ($4.99 deal)", 10);
		expect(long).toMatchObject({ size: 1, spread: false });
		expect(long.stretch).toBeLessThan(100);
	});

	it("spreads the letters of a name too short to fill the week", () => {
		expect(nameFit("X", 10)).toEqual({ stretch: 150, size: 1, spread: true });
	});

	it("sets a name too long for the week smaller, at the narrowest", () => {
		const fit = nameFit("A plan with a much longer name than any today", 10);
		expect(fit).toMatchObject({ stretch: 50, spread: false });
		expect(fit.size).toBeGreaterThan(0.5);
		expect(fit.size).toBeLessThan(1);
	});

	it("never stretches past the font's range, whatever the name", () => {
		for (const name of ["i", "Pro+", "Élan 企业版", "W".repeat(60)]) {
			const { stretch, size } = nameFit(name, 10);
			expect(stretch).toBeGreaterThanOrEqual(50);
			expect(stretch).toBeLessThanOrEqual(150);
			expect(size).toBeGreaterThan(0);
		}
	});
});
