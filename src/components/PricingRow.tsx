import * as Record from "effect/Record";
import type { ReactNode } from "react";
import type { Plan } from "#/domain/model";
import { type PlanValue, unsampledNote } from "#/domain/value";
import { familyName } from "#/lib/families";
import { formatDay, formatMultiple } from "#/lib/format";
import type { PricingStyle } from "#/lib/series";
import { PricingSwatch } from "./chart/PricingKey";
import type { ListedPromotion, ValuedPlan } from "./picker/valuedPlan";
import { UnverifiedPrice } from "./UnverifiedPrice";

/** Keeps a row's text aligned when its pricing has no line on the chart. */
function SwatchSpace() {
	return <span aria-hidden="true" className="w-10 shrink-0" />;
}

/** Shown when the cap covers none of the plan's models, as a published
 * allowance may: there is no multiple to give. */
const NO_MULTIPLE = "—";

/** "12×", or "1.5–6×" when the multiple differs by model. */
function multipleText(value: PlanValue): string {
	const multiples = [...value.families.values()].map((f) => f.valueMultiple);
	if (multiples.length === 0) return NO_MULTIPLE;
	const low = Math.min(...multiples);
	const high = Math.max(...multiples);
	if (formatMultiple(low) === formatMultiple(high)) return formatMultiple(low);
	return `${formatMultiple(low).replace("×", "")}–${formatMultiple(high)}`;
}

/**
 * A source's link beside a plan's figure: a 24px tall target whose negative
 * margins give back all but its 18px line of text, so a row keeps its height.
 */
function SourceLink({
	href,
	title,
	className = "",
	children,
}: {
	href: string;
	title: string;
	className?: string;
	children: ReactNode;
}) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			onClick={(event) => event.stopPropagation()}
			className={`-my-[3px] inline-flex min-h-6 items-center whitespace-nowrap underline decoration-dotted underline-offset-2 hover:text-fg ${className}`.trimEnd()}
			title={title}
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

function MultipleSource({ value }: { value: ValuedPlan }) {
	const { capacity } = value;
	const text = multipleText(value);
	if (capacity.kind === "measured") {
		return (
			<>
				<span
					className="whitespace-nowrap tabular-nums text-12md text-fg"
					title={`${capacity.sampleCount} samples, ${capacity.gaugePercentObserved.toFixed(0)}% of the weekly gauge observed`}
				>
					{text}
				</span>
				<BoostLinks plan={value.plan} />
			</>
		);
	}
	const [source, by] =
		capacity.kind === "published"
			? [capacity.allowance, undefined]
			: [capacity.report, capacity.report.by];
	return (
		<>
			<SourceLink
				href={source.url}
				title={`${source.basis}. ${unsampledNote(by)}`}
				className="tabular-nums"
			>
				{text}
			</SourceLink>
			{capacity.kind === "reported" && <BoostLinks plan={value.plan} />}
		</>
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

export function PlanMultiple({
	value,
	promotions,
}: {
	value: ValuedPlan;
	/** The plan's promotions that its vendor's heading does not already name. */
	promotions: readonly ListedPromotion[];
}) {
	return (
		<span className="flex flex-col items-end gap-1.5 text-12md text-muted">
			<MultipleSource value={value} />
			<PromotionLinks promotions={promotions} />
		</span>
	);
}

export function PlanPrice({ plan }: { plan: Plan }) {
	return (
		<span className="text-11md text-subtle">
			<UnverifiedPrice plan={plan}>${plan.monthlyPriceUsd}</UnverifiedPrice>
			{plan.allowanceKind === "credit" && (
				<span
					className="ml-1.5"
					title="A fixed amount of usage a month at the vendor's rates, not a rate window"
				>
					credit
				</span>
			)}
		</span>
	);
}

/**
 * A checkbox that puts a pricing on the chart, beside the line style the
 * chart draws it with while it has lines there.
 */
export function PricingRow({
	label,
	checked,
	onChange,
	lineStyle,
	detail,
	value,
}: {
	label: string;
	checked: boolean;
	onChange: () => void;
	lineStyle: PricingStyle | undefined;
	detail: ReactNode;
	value: ReactNode;
}) {
	return (
		<label className="flex cursor-pointer items-center gap-1.5 py-1 text-13md hover:text-fg max-lg:min-h-11 max-lg:gap-2 max-lg:text-15md">
			<input
				type="checkbox"
				checked={checked}
				onChange={onChange}
				className="size-3.5 accent-accent"
			/>
			<span className="flex text-muted">
				{lineStyle ? <PricingSwatch pricing={lineStyle} /> : <SwatchSpace />}
			</span>
			<span className={checked ? "text-fg" : "text-muted"}>{label}</span>
			{detail}
			<span className="ml-auto">{value}</span>
		</label>
	);
}
