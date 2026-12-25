import { cn } from "cn";
import { FootingMark } from "#/components/chart/FootingDot";
import type { FamilyId, Plan, Promotion } from "#/domain/model";
import { offerIdentity } from "#/domain/offer-identity";
import type { CapBasis } from "#/domain/recommend";
import { promotionsOn } from "#/domain/value";
import { capFooting } from "#/lib/footing";
import { formatDay, formatPrice } from "#/lib/format";
import { UnverifiedPrice } from "../UnverifiedPrice";

const LINK =
	"underline decoration-dotted underline-offset-2 hover:text-fg max-lg:inline-flex max-lg:min-h-11 max-lg:items-center";

/**
 * One plan in a results list. Narrow, it stacks: name and price, the bar, then
 * the detail beside the source links. From 48rem of list width the four parts
 * line up in columns, so cap use reads straight down the list.
 */
export function PlanRow({
	plan,
	basis,
	share,
	shareLabel,
	detail,
	families,
	lead = false,
}: {
	plan: Plan;
	basis: CapBasis;
	/** What the bar fills, 0 to 1: cap used, or the week covered. */
	share: number;
	/** The bar's text equivalent: "73% used", "60% covered". */
	shareLabel: string;
	detail: string;
	/** The models this plan's verdict ran: their promotions are in its figures. */
	families: readonly FamilyId[];
	/** The verdict's plan: its bar takes the accent. */
	lead?: boolean;
}) {
	return (
		<li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3 @3xl:grid-cols-[minmax(0,12rem)_minmax(0,15rem)_minmax(0,1fr)_auto] @3xl:gap-x-6 @3xl:py-2.5">
			<NameAndPrice plan={plan} />
			<ShareBar share={share} label={shareLabel} lead={lead} />
			<p className="flex flex-wrap items-center gap-x-3 text-13md text-muted">
				<span>{detail}</span>
				<BasisMark basis={basis} />
			</p>
			<SourceLinks plan={plan} />
			<BoostNotes plan={plan} basis={basis} families={families} />
			<PlanPromotions plan={plan} families={families} />
		</li>
	);
}

function NameAndPrice({ plan }: { plan: Plan }) {
	return (
		<p className="col-span-2 flex flex-wrap items-baseline gap-x-2 @3xl:col-span-1">
			<span className="font-medium">{plan.label}</span>
			<span className="text-13md text-muted tabular-nums">
				<UnverifiedPrice plan={plan}>
					{formatPrice(plan.monthlyPriceUsd)}
				</UnverifiedPrice>{" "}
				a month
			</span>
		</p>
	);
}

/** The reported boosts an estimated or measured cap counts, for the models
 * this week uses. */
function BoostNotes({
	plan,
	basis,
	families,
}: {
	plan: Plan;
	basis: CapBasis;
	families: readonly FamilyId[];
}) {
	return families.map((family) => {
		const boost =
			basis !== "published" && plan.reportedCap?.boostByFamily?.[family];
		return boost && <BoostNote key={family} plan={plan} boost={boost} />;
	});
}

function BoostNote({
	plan,
	boost,
}: {
	plan: Plan;
	boost: { note: string; url: string };
}) {
	return (
		<p className="col-span-full text-12md leading-5 text-subtle">
			{boost.note}
			{" · "}
			<a href={boost.url} target="_blank" rel="noreferrer" className={LINK}>
				<span className="sr-only">{plan.label} </span>
				Boost source
			</a>
		</p>
	);
}

/** A plain bar: <meter> paints differently in every browser. */
function ShareBar({
	share,
	label,
	lead,
}: {
	share: number;
	label: string;
	lead: boolean;
}) {
	const width = `${Math.min(Math.max(share, 0), 1) * 100}%`;
	return (
		<div className="col-span-2 flex items-center gap-3 @3xl:col-span-1">
			<div aria-hidden="true" className="h-1 flex-1 rounded-full bg-line">
				<div
					className={cn(
						"h-full rounded-full",
						lead ? "bg-accent" : "bg-subtle",
					)}
					style={{ width }}
				/>
			</div>
			<span className="w-[5.5rem] text-13md text-muted tabular-nums">
				{label}
			</span>
		</div>
	);
}

/** The cap's footing, drawn as the charts draw it: half filled when estimated. */
function BasisMark({ basis }: { basis: CapBasis }) {
	return (
		<span className="flex items-center gap-1.5 text-12md text-subtle">
			<FootingMark footing={capFooting[basis]} />
			{`${basis} cap`}
		</span>
	);
}

function capSourceUrl(plan: Plan): string {
	return (
		plan.reportedCap?.url ?? plan.publishedAllowance?.url ?? plan.sourceUrl
	);
}

function SourceLinks({ plan }: { plan: Plan }) {
	const capUrl = capSourceUrl(plan);
	return (
		<p className="justify-self-end text-13md whitespace-nowrap text-muted">
			<a
				href={plan.sourceUrl}
				target="_blank"
				rel="noreferrer"
				className={LINK}
			>
				<span className="sr-only">{plan.label} </span>
				{capUrl === plan.sourceUrl ? "Pricing and cap" : "Pricing"}
			</a>
			{capUrl !== plan.sourceUrl && <CapSourceLink plan={plan} href={capUrl} />}
		</p>
	);
}

function CapSourceLink({ plan, href }: { plan: Plan; href: string }) {
	return (
		<>
			{" · "}
			<a href={href} target="_blank" rel="noreferrer" className={LINK}>
				<span className="sr-only">{plan.label} </span>
				Cap source
			</a>
		</>
	);
}

/** A caveat for each promotion behind a plan's verdict on `families`: the
 * models this week uses, so the plan fits partly on them. */
export function PlanPromotions({
	plan,
	families,
}: {
	plan: Plan;
	families: readonly FamilyId[];
}) {
	return promotionsOn(plan, families).map((promotion) => (
		<PromotionCaveat
			key={offerIdentity(promotion)}
			plan={plan}
			promotion={promotion}
		/>
	));
}

/** Says the row's figures count a promotion that will end, and where it's from. */
function PromotionCaveat({
	plan,
	promotion,
}: {
	plan: Plan;
	promotion: Promotion;
}) {
	return (
		<p className="col-span-full text-12md leading-5 text-subtle">
			<span className="font-medium text-muted">
				Promo until {formatDay(promotion.endsOn)}:
			</span>{" "}
			{promotion.summary}
			{" · "}
			<a href={promotion.url} target="_blank" rel="noreferrer" className={LINK}>
				<span className="sr-only">{plan.label} promotion </span>
				Source
			</a>
		</p>
	);
}
