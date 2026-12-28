import { describe, expect, it } from "vite-plus/test";
import { boldEms, displayEms } from "./typeWidths";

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
