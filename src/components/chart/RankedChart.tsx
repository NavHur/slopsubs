import { use } from "react";
import type { CostRow } from "#/domain/ranges";
import type { Pricing } from "#/domain/value";
import type { ModelColor } from "#/lib/families";
import { capFooting, type Footing } from "#/lib/footing";
import { formatUsd } from "#/lib/format";
import { ModelColorContext } from "./chartColors";
import { RangeChart } from "./RangeChart";
import { modelRow, type RangeRow, type RangeUnits } from "./rangeRows";

const COST_UNITS: RangeUnits = {
	format: formatUsd,
	axisLabel: "Effective cost, USD (log scale)",
	spoken: "per task",
};

function pricingNote(pricing: Pricing): string {
	return pricing.kind === "plan" ? pricing.plan.label : "API";
}

function footingOf(pricing: Pricing): Footing {
	if (pricing.kind === "api") return "api";
	return capFooting[pricing.allowance.basis];
}

function costRow(row: CostRow, colorOf: ModelColor): RangeRow {
	const { pricing } = row;
	return modelRow(
		row,
		{ note: pricingNote(pricing), footing: footingOf(pricing) },
		colorOf,
	);
}

/** Every model on every compared plan, and those models at API prices, cheapest first. */
export function RankedChart({ rows }: { rows: readonly CostRow[] }) {
	const colorOf = use(ModelColorContext);
	const ranked = rows.map((row) => costRow(row, colorOf));
	return (
		<RangeChart groups={[{ id: "ranked", rows: ranked }]} units={COST_UNITS} />
	);
}
