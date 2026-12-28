import type { ReactNode } from "react";
import type { FamilyId } from "#/domain/model";
import type { EffortValue } from "#/domain/ranges";
import { familyName, type ModelColor } from "#/lib/families";
import type { Footing } from "#/lib/footing";

/** One effort's figure on a row. */
export type RangeDot = { id: string; label: string; value: number };

/** One row: a model, or a model on a plan, with a dot per effort. */
export type RangeRow = {
	id: string;
	label: string;
	/** Muted text after the label, such as the plan or a cap share. */
	note?: string;
	color: string;
	/** What its figures rest on, which its dots' fill shows. */
	footing: Footing;
	/** Lowest effort first. */
	dots: RangeDot[];
};

/** A model's row, from its efforts; the caller sets what differs by chart. */
export function modelRow(
	{
		lineKey,
		family,
		efforts,
	}: { lineKey: string; family: FamilyId; efforts: EffortValue[] },
	{ note, footing }: Pick<RangeRow, "note" | "footing">,
	colorOf: ModelColor,
): RangeRow {
	return {
		id: lineKey,
		label: familyName(family),
		note,
		color: colorOf(family),
		footing,
		dots: efforts.map(({ benchmark, value }) => ({
			id: benchmark.id,
			label: benchmark.effortLabel,
			value,
		})),
	};
}

export type RangeGroup = { id: string; heading?: ReactNode; rows: RangeRow[] };

/** How the chart reads its figures: "tasks a week", "per task". */
export type RangeUnits = {
	format: (value: number) => string;
	/** Names the axis, with its scale. */
	axisLabel: string;
	/** Follows a value read aloud: "410 tasks a week". */
	spoken: string;
};
