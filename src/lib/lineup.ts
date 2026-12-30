// The lineup: the compared plans side by side, and how tall each box, the week
// and the names stand in it.

import type { Plan } from "#/domain/model";
import {
	type PlanGap,
	type Recommendation,
	withRest,
} from "#/domain/recommend";
import { displayEms } from "./typeWidths";
import type { PlanVerdict } from "./verdictCopy";

/** One compared plan: its size against the week, or why there is none. */
export type Column =
	| { kind: "sized"; plan: Plan; verdict: PlanVerdict }
	/** Nobody has published or measured how much it holds. */
	| { kind: "unsized"; plan: Plan }
	/** It doesn't run the week's models, or not at the week's effort. */
	| { kind: "gap"; plan: Plan; gap: PlanGap }
	/** The week has no price, so no plan can be weighed. */
	| { kind: "unpriced"; plan: Plan };

function columnOf(plan: Plan, result: Recommendation): Column {
	if (result.kind === "unpriced") return { kind: "unpriced", plan };
	const reach = result.reaches.find((each) => each.plan.id === plan.id);
	if (!reach) {
		const gap = result.gapsAtAnyPrice.find((each) => each.plan.id === plan.id);
		return gap ? { kind: "gap", plan, gap } : { kind: "unsized", plan };
	}
	const verdict =
		reach.kind === "short" ? withRest(reach, result.apiUsdPerMonth) : reach;
	return { kind: "sized", plan, verdict };
}

/** Whether a column's box has an estimated size, which its edge shows. */
export function isEstimate(column: Column): boolean {
	return column.kind === "sized" && column.verdict.basis === "estimated";
}

/** Whether nobody can tell if a column's plan holds the week: its size, or the
 * cost of its models, is unknown. */
export function isUnweighed(column: Column): boolean {
	return (
		column.kind === "unsized" ||
		(column.kind === "gap" && column.gap.gap === "cost")
	);
}

function weeksOf(column: Column): number {
	return column.kind === "sized" ? column.verdict.weeks : 0;
}

/** The plans' columns, cheapest first; at one price, the larger leads. */
export function lineupColumns(
	plans: readonly Plan[],
	result: Recommendation,
): Column[] {
	const columns = plans.map((plan) => columnOf(plan, result));
	return [...columns].sort(
		(a, b) =>
			a.plan.monthlyPriceUsd - b.plan.monthlyPriceUsd ||
			weeksOf(b) - weeksOf(a),
	);
}

/**
 * How tall a column's parts stand, each as a part of the tallest thing in the
 * lineup: its largest box, or the week when no box holds it.
 */
export type Heights = {
	/** Zero without a box. */
	box: number;
	/** Zero where the week isn't drawn. */
	week: number;
	/** Where the name has room so that no edge crosses it: at the top of its
	 * box, at the top of the week that stands over the box, or over both. */
	name: "box" | "week" | "over";
};

/** A box's open flaps, which a name has to clear. */
const FLAPS = 0.085;
/** What a name's first line needs, and each line after it. */
const NAME_EDGE = 0.07;
const NAME_LINE = 0.2;

/** The most lines a name takes where a line is `width` ems wide. */
function linesOf(name: string, width: number): number {
	let lines = 0;
	let line = "";
	for (const word of name.split(" ")) {
		const longer = `${line} ${word}`;
		const fits = lines > 0 && displayEms(longer) <= width;
		if (!fits) lines += 1;
		line = fits ? longer : word;
	}
	return lines;
}

/** The ems of the widest word in these names: every name is set at a size at
 * which it fits a column. */
export function widestWord(names: readonly string[]): number {
	return Math.max(...names.flatMap((name) => name.split(" ")).map(displayEms));
}

function namePlace(box: number, week: number, needs: number): Heights["name"] {
	if (box >= needs) return "box";
	const over = box === 0 ? 0 : box + FLAPS;
	return week >= over + needs ? "week" : "over";
}

/** One column's name, and how many weeks its box holds: none without a size. */
export type Standing = { name: string; weeks: number | null };

/** How many weeks the tallest thing in the lineup holds. */
function tallestOf(standings: readonly Standing[]): number {
	return Math.max(1, ...standings.map(({ weeks }) => weeks ?? 0));
}

/** The week's part of the tallest thing in the lineup. */
export function weekPart(standings: readonly Standing[]): number {
	return 1 / tallestOf(standings);
}

/** Where everything in the lineup stands. A plan with no known size has only
 * its name; paying per token is a week without a box. `width` is the widest
 * word, in ems, that the names' type is sized by where it is largest. */
export function lineupHeights(
	standings: readonly Standing[],
	width = widestWord(standings.map(({ name }) => name)),
): Heights[] {
	const tallest = tallestOf(standings);
	return standings.map(({ name, weeks }) => {
		if (weeks === null) return { box: 0, week: 0, name: "over" };
		const box = weeks / tallest;
		const week = 1 / tallest;
		const needs = NAME_EDGE + NAME_LINE * linesOf(name, width);
		return { box, week, name: namePlace(box, week, needs) };
	});
}

/** The fewest columns to leave room for: two on a phone, three where more than
 * three fit. A lone box would be too wide to read as one. */
function leastAcross(room: number): number {
	return room > 3 ? 3 : 2;
}

/** How many columns stand side by side where `room` of them fit. More take as
 * many rows as they need, filled evenly. */
export function columnsAcross(count: number, room: number): number {
	const rows = Math.ceil(count / room);
	return rows > 1
		? Math.ceil(count / rows)
		: Math.max(count, leastAcross(room));
}
