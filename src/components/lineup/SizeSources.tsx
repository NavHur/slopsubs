import type { PlanValue } from "#/domain/value";
import { type FitInputs, runsOnAny } from "#/lib/fit";
import type { Column } from "#/lib/lineup";
import { modelsPhrase } from "#/lib/questionCopy";
import { multipleLine, samplesLine } from "#/lib/sizeCopy";
import type { PlanVerdict } from "#/lib/verdictCopy";
import type { Comparison } from "../page/useComparison";
import { PlanSource, SourceRow } from "../PlanSources";
import { PlanDetails, PlanPromotions } from "../week/PlanDetails";
import { valueOf } from "./columnValue";

type SizeProps = { column: Column; value: PlanValue; inputs: FitInputs };

/** What the compared boxes' sizes rest on: how each is known, what it counts,
 * and where to read it. */
export function SizeSources({ comparison }: { comparison: Comparison }) {
	const { columns, week } = comparison;
	if (columns.length === 0) return null;
	return (
		<details>
			<summary className="min-h-8 w-fit cursor-pointer text-20md font-bold">
				What these sizes rest on
			</summary>
			<ul className="size-sources">
				{columns.map((column) => (
					<SizeSource
						key={column.plan.id}
						column={column}
						value={valueOf(comparison, column)}
						inputs={week.inputs}
					/>
				))}
			</ul>
		</details>
	);
}

function SizeSource({ column, value, inputs }: SizeProps) {
	return (
		<li>
			<h3 className="display text-28md">{column.plan.label}</h3>
			{column.kind === "sized" ? (
				<SizedSource verdict={column.verdict} value={value} inputs={inputs} />
			) : (
				<UnsizedSource column={column} value={value} />
			)}
		</li>
	);
}

function SizedSource({
	verdict,
	value,
	inputs,
}: Omit<SizeProps, "column"> & { verdict: PlanVerdict }) {
	return (
		<>
			<PlanDetails verdict={verdict} pickedModel={runsOnAny(inputs)}>
				<UseLines value={value} />
			</PlanDetails>
			<PlanPromotions verdict={verdict} />
		</>
	);
}

/** How much the plan gives for its price, and what kind of limit it has. */
function UseLines({ value }: { value: PlanValue }) {
	const lines = [
		multipleLine(value),
		samplesLine(value),
		value.plan.allowanceKind === "credit" &&
			"It sells a fixed amount of usage a month at the vendor's rates, not a rate window.",
	];
	return lines.map((line) => line && <p key={line}>{line}</p>);
}

/** What is known of a plan that has no box this week. */
function UnsizedSource({ column, value }: Omit<SizeProps, "inputs">) {
	const { plan } = column;
	return (
		<>
			{column.kind === "unsized" ? (
				<p>
					Nobody has published or measured how much it holds. Its limits as the
					vendor puts them: {plan.limits}
				</p>
			) : (
				<UseLines value={value} />
			)}
			<p>Runs {modelsPhrase(plan.families)}.</p>
			<SourceRow>
				<PlanSource plan={plan} href={plan.sourceUrl}>
					Pricing source
				</PlanSource>
			</SourceRow>
		</>
	);
}
