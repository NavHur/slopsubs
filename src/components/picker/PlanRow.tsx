import * as Record from "effect/Record";
import type { ReactNode } from "react";
import type { Plan } from "#/domain/model";
import { type PlanValue, unsampledNote } from "#/domain/value";
import { familyName } from "#/lib/families";
import { capFooting } from "#/lib/footing";
import { formatDay, formatMultiple } from "#/lib/format";
import type { PricingStyle } from "#/lib/series";
import { CAP_LABEL, markedPrice } from "#/lib/verdictCopy";
import { FootingMark } from "../chart/FootingDot";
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
			className="action inline-flex min-h-6 items-center gap-1.5 text-right"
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

/** The plan's multiple, marked as the charts mark its cap: half filled when it
 * is an estimate. The key over the list names the marks. */
function Multiple({ value }: { value: ValuedPlan }) {
	const { capacity } = value;
	const basis = capacity.kind === "reported" ? "estimated" : capacity.kind;
	const marked = (
		<>
			<FootingMark footing={capFooting[basis]} />
			<span className="whitespace-nowrap">{multipleText(value)}</span>{" "}
			<span className="sr-only">{CAP_LABEL[basis]}</span>
		</>
	);
	if (capacity.kind === "measured") {
		return (
			<span
				className="inline-flex min-h-6 items-center gap-1.5 font-bold"
				title={`${capacity.sampleCount} samples, ${capacity.gaugePercentObserved.toFixed(0)}% of the weekly gauge observed`}
			>
				{marked}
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
			{marked}
		</SourceLink>
	);
}

/** Where a plan's price is read, or all of a vendor's. */
export function PriceLink({ of, href }: { of: string; href: string }) {
	return (
		<SourceLink href={href} title="Where the price comes from">
			<span className="sr-only">{of}: </span>
			Pricing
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

/** What raises the plan's caps, and where its price is read. */
function PlanLinks({
	value: { plan, capacity },
	promotions,
	linksPrice,
}: Pick<PlanRowProps, "value" | "promotions" | "linksPrice">) {
	return (
		<span className="flex flex-wrap justify-end gap-x-3">
			{capacity.kind !== "published" && <BoostLinks plan={plan} />}
			<PromotionLinks promotions={promotions} />
			{linksPrice && <PriceLink of={plan.label} href={plan.sourceUrl} />}
		</span>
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
	/** Whether to link the plan's price: its vendor's heading does not. */
	linksPrice: boolean;
	checked: boolean;
	/** How the charts draw it while they have lines for it. */
	style: PricingStyle | undefined;
	onToggle: () => void;
};

export function PlanRow({
	checked,
	style,
	onToggle,
	...figures
}: PlanRowProps) {
	const { value } = figures;
	return (
		<li className="flex items-start gap-3 text-17md leading-snug">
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
				{isValued(value) ? <Multiple value={value} /> : "no known cap"}
				<PlanLinks {...figures} />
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
