import * as Record from "effect/Record";
import type { ReactNode } from "react";
import type { Plan } from "#/domain/model";
import { type PlanValue, unsampledNote } from "#/domain/value";
import { familyName } from "#/lib/families";
import { formatDay, formatMultiple } from "#/lib/format";
import type { PricingStyle } from "#/lib/series";
import { markedPrice } from "#/lib/verdictCopy";
import { PricingSwatch } from "../chart/PricingKey";
import { isValued, type ListedPromotion, type ValuedPlan } from "./valuedPlan";

/** Shown when the cap covers none of the plan's models, as a published
 * allowance may: there is no multiple to give. */
const NO_MULTIPLE = "no multiple";

/** "12×", or "1.5–6×" when the multiple differs by model. */
function multipleText(value: PlanValue): string {
	const multiples = [...value.families.values()].map((f) => f.valueMultiple);
	if (multiples.length === 0) return NO_MULTIPLE;
	const low = Math.min(...multiples);
	const high = Math.max(...multiples);
	if (formatMultiple(low) === formatMultiple(high)) return formatMultiple(low);
	return `${formatMultiple(low).replace("×", "")}–${formatMultiple(high)}`;
}

/** A figure that leads to its source, at least 24px tall for a finger. One that
 * names a model may take a few lines, so a long name leaves the plan's room. */
function SourceLink({
	href,
	title,
	children,
}: {
	href: string;
	title: string;
	children: ReactNode;
}) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			title={title}
			className="action inline-flex min-h-6 items-center text-right"
		>
			{children}
		</a>
	);
}

/** A link per reported boost the plan's caps count. */
function BoostLinks({ plan }: { plan: Plan }) {
	const boosts = plan.reportedCap?.boostByFamily;
	if (!boosts) return null;
	return Record.toEntries(boosts).map(([family, boost]) => (
		<SourceLink key={family} href={boost.url} title={boost.note}>
			{familyName(family)} {boost.factor}×
		</SourceLink>
	));
}

function Multiple({ value }: { value: ValuedPlan }) {
	const { capacity } = value;
	const text = multipleText(value);
	if (capacity.kind === "measured") {
		return (
			<span
				className="font-bold whitespace-nowrap"
				title={`${capacity.sampleCount} samples, ${capacity.gaugePercentObserved.toFixed(0)}% of the weekly gauge observed`}
			>
				{text}
			</span>
		);
	}
	const [source, by] =
		capacity.kind === "published"
			? [capacity.allowance, undefined]
			: [capacity.report, capacity.report.by];
	return (
		<SourceLink
			href={source.url}
			title={`${source.basis}. ${unsampledNote(by)}`}
		>
			<span className="whitespace-nowrap">{text}</span>
		</SourceLink>
	);
}

/** Each promotion's usage factor, and the models it is limited to, linked to
 * its terms. */
export function PromotionLinks({
	promotions,
}: {
	promotions: readonly ListedPromotion[];
}) {
	return promotions.map(
		({ summary, endsOn, url, usageFactor, onlyFamilies }) => {
			const models = onlyFamilies.map(familyName).join(", ");
			return (
				<SourceLink
					key={summary}
					href={url}
					title={`Until ${formatDay(endsOn)}: ${summary}`}
				>
					{`${models} ${usageFactor}× promo`.trimStart()}
				</SourceLink>
			);
		},
	);
}

function PlanFigures({
	value,
	promotions,
}: {
	value: PlanValue;
	promotions: readonly ListedPromotion[];
}) {
	if (!isValued(value)) return "no known cap";
	return (
		<>
			<Multiple value={value} />
			{value.capacity.kind !== "published" && <BoostLinks plan={value.plan} />}
			<PromotionLinks promotions={promotions} />
		</>
	);
}

/** "$20", or "$20 credit" for a plan that sells a fixed amount of usage. */
export function PlanPrice({ plan }: { plan: Plan }) {
	return (
		<span className="whitespace-nowrap">
			{markedPrice(plan)}
			{plan.allowanceKind === "credit" && " credit"}
		</span>
	);
}

/** A plan's checkbox, and what each of its dollars buys. */
export type PlanRowProps = {
	value: PlanValue;
	/** The plan's promotions that its vendor's heading does not already name. */
	promotions: readonly ListedPromotion[];
	checked: boolean;
	/** How the charts draw it while they have lines for it. */
	style: PricingStyle | undefined;
	onToggle: () => void;
};

export function PlanRow({
	value,
	promotions,
	checked,
	style,
	onToggle,
}: PlanRowProps) {
	return (
		<li className="flex items-start gap-3 text-15md leading-snug">
			<label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-start gap-2.5 py-1.5 pointer-coarse:min-h-11 pointer-coarse:py-2.5">
				<input
					type="checkbox"
					checked={checked}
					onChange={onToggle}
					className="check"
				/>
				<PlanTitle plan={value.plan} style={style} />
			</label>
			<span className="flex max-w-1/2 flex-col items-end py-1 [overflow-wrap:anywhere] pointer-coarse:py-2">
				<PlanFigures value={value} promotions={promotions} />
			</span>
		</li>
	);
}

function PlanTitle({ plan, style }: { plan: Plan; style?: PricingStyle }) {
	return (
		<span className="min-w-0">
			<span className="font-bold">{plan.label}</span> <PlanPrice plan={plan} />
			{style && (
				<span className="ml-2 inline-block align-middle">
					<PricingSwatch pricing={style} />
				</span>
			)}
		</span>
	);
}
