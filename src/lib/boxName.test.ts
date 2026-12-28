import { describe, expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { boxName } from "./boxName";
import { boldEms, displayEms } from "./typeWidths";

describe("the name on a box", () => {
	it("breaks where its longer line is shortest", () => {
		expect(boxName("Claude Pro").lines).toEqual(["Claude", "Pro"]);
		expect(boxName("Google AI Pro ($4.99 deal)").lines).toEqual([
			"Google AI Pro",
			"($4.99 deal)",
		]);
	});

	it("stays whole when it is one word", () => {
		const { lines, whole, widest } = boxName("Copilot");
		expect(lines).toEqual(["Copilot"]);
		expect(widest).toBe(whole);
	});

	it.each(plans.map(({ label }) => label))("keeps all of %s", (label) => {
		const { lines, whole, widest } = boxName(label);
		expect(lines.join(" ")).toBe(label);
		expect(widest).toBe(Math.max(...lines.map(displayEms)));
		expect(widest).toBeLessThanOrEqual(whole);
	});
});

describe("the width of text", () => {
	it("is the sum of its letters'", () => {
		expect(displayEms("$20")).toBeCloseTo(0.46 + 0.413 + 0.456, 6);
		expect(boldEms("a a")).toBeCloseTo(0.42 + 0.154 + 0.42, 6);
	});

	it("takes a letter it doesn't know for a wide one", () => {
		expect(displayEms("é")).toBeGreaterThan(displayEms("e"));
		expect(displayEms("\n")).toBeGreaterThan(displayEms(" "));
	});
});
