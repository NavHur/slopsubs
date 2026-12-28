import { expect, it } from "vite-plus/test";
import { priceEms, priceParts } from "./priceParts";

it.each([
	["$20", "$20", ""],
	["$19.99", "$19", "99"],
	["$1,199.50", "$1,199", "50"],
	["$20*", "$20", "*"],
	["$4.99*", "$4", "99*"],
])("raises the cents and the star of %s", (amount, dollars, raised) => {
	expect(priceParts(amount)).toEqual({ dollars, raised });
});

it.each(["$0.087", "$199.986", "$4.33M"])(
	"keeps %s whole, whose end isn't two cents",
	(amount) => {
		expect(priceParts(amount)).toEqual({ dollars: amount, raised: "" });
	},
);

it("counts raised cents at half their size", () => {
	const [whole, cents] = [priceEms("$19"), priceEms("$19.99")];
	expect(cents).toBeGreaterThan(whole);
	expect(cents - whole).toBeCloseTo((priceEms("$99") - priceEms("$")) / 2);
});
