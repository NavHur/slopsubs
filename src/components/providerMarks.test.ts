import { describe, expect, it } from "vite-plus/test";
import { COVERED_FAMILIES, familyLabId } from "#/lib/families";
import { PROVIDER_MARKS } from "./providerMarks";

describe("PROVIDER_MARKS", () => {
	it("has a mark for the lab of every model a plan covers", () => {
		const missing = COVERED_FAMILIES.map(familyLabId).filter(
			(lab) => !PROVIDER_MARKS.has(lab),
		);
		expect(missing).toEqual([]);
	});
});
