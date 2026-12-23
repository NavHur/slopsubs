import { expect, it } from "vite-plus/test";
import { lineOpacities } from "./markupOpacity";
import { point, pointLabelOf } from "./valueFixtures";

it("rejects a labelled point without a preceding series path", () => {
	const label = pointLabelOf(point);
	expect(() => lineOpacities(`<g aria-label="${label}"></g>`, [point])).toThrow(
		label,
	);
});
