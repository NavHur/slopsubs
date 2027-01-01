// Measures whether what has the focus is all in sight on the built page.

import { Effect, Schema } from "effect";
import type { Page } from "playwright-core";
import { browserRead } from "./effects/browser.ts";
import { focusAreas, focusCovers } from "./smoke-page-checks.ts";

const Edges = Schema.Struct({
	left: Schema.Number,
	top: Schema.Number,
	right: Schema.Number,
	bottom: Schema.Number,
});
const Area = Schema.Struct({
	...Edges.fields,
	what: Schema.String,
	clipsX: Schema.Boolean,
	clipsY: Schema.Boolean,
});
const Focus = Schema.NullOr(
	Schema.Struct({
		name: Schema.String,
		box: Edges,
		areas: Schema.Array(Area),
	}),
);

/** The sides of `box` past an area that clips them, beyond 1px of rounding. */
function past(box: typeof Edges.Type, area: typeof Area.Type) {
	const sides = [
		{ side: "left", px: area.left - box.left, clips: area.clipsX },
		{ side: "right", px: box.right - area.right, clips: area.clipsX },
		{ side: "top", px: area.top - box.top, clips: area.clipsY },
		{ side: "bottom", px: box.bottom - area.bottom, clips: area.clipsY },
	];
	return sides
		.filter(({ px, clips }) => clips && px > 1)
		.map(
			({ side, px }) => `${Math.round(px)}px past the ${side} of ${area.what}`,
		);
}

/** Why what has the focus isn't all in sight, or "" when it is. */
export const focusHidden = Effect.fnUntraced(function* (page: Page) {
	const focus = yield* browserRead(Focus, "Measure the focus", () =>
		page.evaluate(focusAreas),
	);
	if (!focus) return "Nothing has the focus";
	const covers = yield* browserRead(
		Schema.Array(Schema.String),
		"Look over the focus",
		() => page.evaluate(focusCovers),
	);
	const cut = focus.areas.flatMap((area) => past(focus.box, area));
	const problems = [...cut, ...covers];
	return problems.length ? `${focus.name}: ${problems.join(", ")}` : "";
});
