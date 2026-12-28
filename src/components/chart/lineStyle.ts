import type { SVGAttributes } from "react";
import type { Footing } from "#/lib/footing";

type LineStyle = Pick<
	SVGAttributes<SVGElement>,
	"strokeWidth" | "strokeDasharray" | "strokeLinecap"
>;

const SOLID: LineStyle = { strokeWidth: 3.5 };

/** How a line draws: solid on a plan, and a thinner row of dots at API
 * prices, as its points are hollow. */
export const LINE_STYLE = {
	plan: SOLID,
	estimated: SOLID,
	// A dash of next to no length with round ends is a dot.
	api: { strokeWidth: 2.25, strokeDasharray: "0.1 5", strokeLinecap: "round" },
} satisfies Record<Footing, LineStyle>;
