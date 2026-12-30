import type { PlanValue } from "#/domain/value";
import { rateLine } from "#/lib/columnCopy";
import { type FitInputs, runsOnAny } from "#/lib/fit";
import type { Column } from "#/lib/lineup";
import { modelsPhrase } from "#/lib/questionCopy";
import { multipleLine, samplesLine } from "#/lib/sizeCopy";
import type { PlanVerdict } from "#/lib/verdictCopy";
import { perTokenEdge } from "#/lib/weekCopy";
import type { Comparison } from "../page/useComparison";
import { PlanSource, SourceRow } from "../PlanSources";
import { PlanDetails, PlanPromotions } from "../week/PlanDetails";
import { valueOf } from "./columnValue";

type SizeProps = { column: Column; value: PlanValue; inputs: FitInputs };

/** What the compared boxes' sizes rest on: how each is known, what it counts,
 * and where to read it. */
export function SizeSources({ comparison }: { comparison: Comparison }) {
	const { columns, week } = comparison;
	const edge = tokenEdge(comparison);
	if (columns.length === 0 && !edge) return null;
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
				{edge && <PerTokenReach edge={edge} />}
			</ul>
		</details>
	);
}

/** Up to what size of week paying per token costs less than any plan, while it
 * stands beside them. */
function tokenEdge({ api, result, week, benchmarkName }: Comparison) {
	if (!api || result.kind !== "ranked") return null;
	return perTokenEdge(result, week.inputs, benchmarkName);
}

function PerTokenReach({ edge }: { edge: string }) {
	return (
		<li>
			<h3 className="display text-28md">Pay per token</h3>
			<p>{edge}.</p>
		</li>
	);
}

function SizeSource({ column, value, inputs }: SizeProps) {
	const [known] = value.families.values();
	return (
		<li>
			<h3 className="display text-28md">{column.plan.label}</h3>
			{column.kind !== "unsized" && known ? (
				<KnownSource
					column={column}
					value={value}
					inputs={inputs}
					basis={known.allowance.basis}
				/>
			) : (
				<UnknownSource column={column} />
			)}
		</li>
	);
}

/** A plan with a known cap, whether or not the week can be weighed on it. Its
 * multiple counts every model that has a size, so each one's promotion is named. */
function KnownSource({
	column,
	value,
	inputs,
	basis,
}: SizeProps & { basis: PlanVerdict["basis"] }) {
	const { plan } = column;
	const counted = [...value.families.keys()];
	const isSized = column.kind === "sized";
	return (
		<>
			<PlanDetails
				verdict={isSized ? column.verdict : { plan, basis, families: counted }}
				counted={counted}
				pickedModel={runsOnAny(inputs)}
			>
				{isSized && <p>{rateLine(column.verdict, inputs)}</p>}
				<UseLines value={value} />
				{!isSized && <p>Runs {modelsPhrase(plan.families)}.</p>}
			</PlanDetails>
			<PlanPromotions verdict={{ plan, families: counted }} />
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

/** What is known of a plan whose size nobody knows. */
function UnknownSource({ column: { plan } }: { column: Column }) {
	return (
		<>
			<p>
				Nobody has published or measured how much it holds. Its limits as the
				vendor puts them: {plan.limits}
			</p>
			<p>Runs {modelsPhrase(plan.families)}.</p>
			<SourceRow>
				<PlanSource plan={plan} href={plan.sourceUrl}>
					Pricing source
				</PlanSource>
			</SourceRow>
		</>
	);
}
