import type { CSSProperties } from "react";
import { type NameFit, nameFit } from "#/lib/nameFit";

/** Units of the drawing per em of the full type size. */
const EM = 100;
/** The line's height and its baseline, in ems: room for the tallest letters
 * and for the tails of "p" and "y". */
const LINE = 1;
const BASELINE = 0.76;

/** Past the last letter, and before the first, so a plan that lasts the week,
 * or no plan at all, has no end to draw. */
const WHOLE_WEEK = 1.1;
const NO_WEEK = -0.1;

function inkEnd(weeks: number): number {
	if (weeks >= 1) return WHOLE_WEEK;
	return weeks > 0 ? weeks : NO_WEEK;
}

/** One layer of the name: its letters, set to span the week exactly. */
function Letters({
	name,
	span,
	fit: { stretch, size, spread },
}: {
	name: string;
	span: number;
	fit: NameFit;
}) {
	return (
		<svg viewBox={`0 0 ${span * EM} ${LINE * EM}`}>
			<text
				y={BASELINE * EM}
				textLength={span * EM}
				lengthAdjust={spread ? "spacing" : "spacingAndGlyphs"}
				style={{
					fontSize: `${(size * EM).toFixed(2)}px`,
					fontStretch: `${stretch.toFixed(1)}%`,
				}}
			>
				{name}
			</text>
		</svg>
	);
}

/**
 * A name set across the week, Monday to Sunday: solid as far as `weeks`
 * reaches, a line where that ends, then hollow. It is a picture; the text
 * beside it says the same.
 */
export function PlanName({
	name,
	weeks,
	estimated,
	span,
	className = "",
}: {
	name: string;
	/** How many such weeks are covered; one or more leaves nothing hollow. */
	weeks: number;
	/** Whether the cap is an estimate, which ends the ink in a slant. */
	estimated: boolean;
	/** The ems of type the week is wide, so fewer is larger. */
	span: number;
	className?: string;
}) {
	const style: CSSProperties & Record<"--to", string> = {
		"--to": `${(inkEnd(weeks) * 100).toFixed(2)}%`,
	};
	// Once for both layers: it runs on every step of a drag.
	const fit = nameFit(name, span);
	return (
		<span
			aria-hidden="true"
			data-estimated={estimated || undefined}
			className={`plan-name ${className}`.trimEnd()}
			style={style}
		>
			<Letters name={name} span={span} fit={fit} />
			<Letters name={name} span={span} fit={fit} />
		</span>
	);
}
