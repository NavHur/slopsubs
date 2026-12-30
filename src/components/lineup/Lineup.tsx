import type { CSSProperties } from "react";
import type { Recommendation } from "#/domain/recommend";
import {
	type Column,
	columnsAcross,
	lineupHeights,
	type Standing,
	weekPart,
	widestWord,
} from "#/lib/lineup";
import { priceEms } from "#/lib/priceParts";
import { markedPrice } from "#/lib/verdictCopy";
import { perTokenCost } from "#/lib/weekCopy";
import type { Comparison } from "../page/useComparison";
import { AddColumn } from "./AddColumn";
import { valueOf } from "./columnValue";
import { PlanColumn } from "./PlanColumn";
import { TokenColumn } from "./TokenColumn";

type Priced = Extract<Recommendation, { kind: "ranked" }>;

/** Paying per token, as a column: the week on its own, in no box. */
const PER_TOKEN = { name: "Pay per token", weeks: 0 } satisfies Standing;

/** How many columns stand side by side at each width that lineup.css tells
 * apart, by how many fit there. The narrow ones have no room for paying per
 * token beside the plans, and only the widest have a place to add one. */
function acrossStyle(plans: number, tokens: number) {
	const all = plans + tokens;
	const withAdd = all + 1;
	return {
		"--across-2": columnsAcross(plans, 2),
		"--across-3": columnsAcross(plans, 3),
		"--across-4": columnsAcross(all, 4),
		"--across-5": columnsAcross(withAdd, 5),
		"--across-6": columnsAcross(withAdd, 6),
		"--across-7": columnsAcross(withAdd, 7),
	};
}

/** The widest name and price of the plans, and of every column, for the widths
 * without and with paying per token. */
type Widest = Record<
	"--plan-word" | "--plan-price" | "--every-word" | "--every-price",
	number
>;

function widestOf(columns: readonly Column[], priced: Priced | null) {
	const names = columns.map(({ plan }) => plan.label);
	// With nothing compared, only the place to add a plan is there.
	const every =
		priced || names.length === 0 ? [...names, PER_TOKEN.name] : names;
	const prices = pricesOf(columns, priced).map(priceEms);
	const plans = columns.map(({ plan }) => priceEms(markedPrice(plan)));
	return {
		// With no plan compared, paying per token is all there is to size by.
		"--plan-word": widestWord(columns.length > 0 ? names : every),
		"--plan-price": Math.max(1, ...(columns.length > 0 ? plans : prices)),
		"--every-word": widestWord(every),
		"--every-price": Math.max(1, ...prices),
	} satisfies Widest;
}

function standingOf(column: Column): Standing {
	const weeks = column.kind === "sized" ? column.verdict.weeks : null;
	return { name: column.plan.label, weeks };
}

/** The compared plans side by side, each box as tall as the work its plan holds
 * in a week, and beside them what that week costs with no plan. */
export function Lineup({ comparison }: { comparison: Comparison }) {
	const { result, api, columns, said } = comparison;
	const priced = api && result.kind === "ranked" ? result : null;
	const standings = columns.map(standingOf);
	const all = priced ? [...standings, PER_TOKEN] : standings;
	const widest = widestOf(columns, priced);
	const heights = lineupHeights(all, widest["--plan-word"]);
	const style: CSSProperties & Widest = {
		...acrossStyle(columns.length, priced ? 1 : 0),
		...widest,
	};
	return (
		<ul className="columns" style={style}>
			{columns.map((column, i) => (
				<PlanColumn
					key={column.plan.id}
					column={column}
					value={valueOf(comparison, column)}
					heights={heights[i]}
					isNamed={said.named === column.plan.id}
					comparison={comparison}
				/>
			))}
			{priced && (
				<TokenColumn
					name={PER_TOKEN.name}
					heights={heights[columns.length]}
					isNamed={said.named === "api"}
					result={priced}
					comparison={comparison}
				/>
			)}
			<AddColumn week={weekPart(standings)} comparison={comparison} />
		</ul>
	);
}

function pricesOf(columns: readonly Column[], priced: Priced | null): string[] {
	const prices = columns.map(({ plan }) => markedPrice(plan));
	return priced ? [...prices, perTokenCost(priced)] : prices;
}
