import { cn } from "cn";
import { use } from "react";
import { PlanSource, PlanSources, SourceRow } from "#/components/PlanSources";
import type { Promotion } from "#/domain/model";
import type { Pricing, ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import {
	formatApiComparison,
	formatCapShare,
	formatDay,
	formatFasterFill,
	formatUsd,
} from "#/lib/format";
import { ModelColorContext } from "./chartColors";
import {
	FIGURE_CLASS,
	PerTaskTable,
	PointComparison,
	ROW_LABEL_CLASS,
} from "./PointComparison";
import { pointMetricRows } from "./pointMetrics";
import { pricedOn } from "./pointPricing";

/** A shown point, what it is weighed against, and what its card lets a visitor
 * do. */
export type PointDetailsProps = {
	point: ValuePoint;
	/** The pinned point this one is compared with, if another is pinned. */
	selected: ValuePoint | null;
	/** Pinned details stay open and can be closed. A single pinned point also
	 * offers to be compared. */
	pinned: boolean;
	onClose: () => void;
	/** How pinned details offer to hold another point against them. */
	compare: CompareNext;
	/** The plotted benchmark, which names, formats and sources the score. */
	view: BenchmarkView;
};

/**
 * What a card says of one point. With a `selected` point, its figures sit
 * beside the selected one's for comparison.
 */
export function PointDetails(props: PointDetailsProps) {
	const { point, pinned, onClose } = props;
	return (
		<>
			<PointHeader point={point} pinned={pinned} onClose={onClose} />
			<PointFigures {...props} />
		</>
	);
}

/** The comparison with the pinned point, or one point's own figures. */
function PointFigures({
	point,
	selected,
	pinned,
	compare,
	view,
}: PointDetailsProps) {
	if (selected)
		return <PointComparison selected={selected} hovered={point} view={view} />;
	return (
		<>
			<PointSummary point={point} view={view} pinned={pinned} />
			{pinned && <CompareHint compare={compare} />}
		</>
	);
}

type PlanPointProps = {
	point: ValuePoint;
	pricing: Extract<Pricing, { kind: "plan" }>;
};

/**
 * How a plan point compares with paying per token. The notes say when the
 * model's weekly quota is smaller: held to part of the cap, or filling it
 * faster per API dollar than the plan's other models.
 */
function PlanPricing({ point: { benchmark }, pricing }: PlanPointProps) {
	const { allowance, plan } = pricing;
	const { share, fillsFaster } = allowance;
	const cap = formatCapShare(share);
	const creditSource =
		plan.allowanceKind === "credit" && allowance.basis === "published"
			? allowance.source
			: null;
	return (
		<>
			<p className="mt-2 border-t-2 border-grid pt-2">
				<b className="font-bold">
					{formatApiComparison(pricing.valueMultiple)}
				</b>{" "}
				<span className="text-muted tabular-nums">
					({formatUsd(benchmark.costPerTaskUsd)})
				</span>
			</p>
			{creditSource && (
				<p className="text-muted">{`Credit plan: ${creditSource}`}</p>
			)}
			{cap && <p className="text-muted">{`Up to ${cap}`}</p>}
			{fillsFaster && (
				<p className="text-muted">
					{`Fills the cap ${formatFasterFill(fillsFaster.times, familyName(fillsFaster.than))}`}
				</p>
			)}
		</>
	);
}

/** The point's model, effort and pricing, and a close button when pinned. */
function PointHeader({
	point,
	pinned,
	onClose,
}: {
	point: ValuePoint;
	pinned: boolean;
	onClose: () => void;
}) {
	const { benchmark } = point;
	const colorOf = use(ModelColorContext);
	return (
		<>
			<div className="flex min-h-8 items-center justify-between gap-2">
				<b
					className="min-w-0 truncate text-18md"
					style={{ color: colorOf(benchmark.family) }}
				>
					{familyName(benchmark.family)}
				</b>
				{pinned && <CloseButton onClose={onClose} />}
			</div>
			<p className="text-muted">
				{benchmark.effortLabel} · {pricedOn(point, "Pay per token (API)")}
			</p>
		</>
	);
}

/**
 * One point's figures, how its plan compares with the API, any promo behind
 * them, and their source. A comparison leaves these out to stay on the table.
 */
function PointSummary({
	point,
	view,
	pinned,
}: {
	point: ValuePoint;
	view: BenchmarkView;
	pinned: boolean;
}) {
	const { benchmark, pricing } = point;
	const planPricing = pricing.kind === "plan" ? pricing : null;
	const source = view.pointSource(benchmark);
	return (
		<>
			<PointMetrics point={point} view={view} />
			{planPricing && <PlanNotes point={point} pricing={planPricing} />}
			<SourceRow
				className={cn("mt-1.5", pinned && "[&_a]:pointer-events-auto")}
			>
				{planPricing && <PlanLinks point={point} pricing={planPricing} />}
				<a
					href={source.url}
					target="_blank"
					rel="noreferrer"
					className="action"
				>
					{source.name}
				</a>
			</SourceRow>
		</>
	);
}

/** What stands behind a plan point's figures. */
function PlanNotes({ point, pricing }: PlanPointProps) {
	const promotion = pricing.plan.promotionByFamily[point.benchmark.family];
	return (
		<>
			<PlanPricing point={point} pricing={pricing} />
			{promotion && <PromotionNote promotion={promotion} />}
		</>
	);
}

/** Where a plan point's price, cap and promotion can be checked. */
function PlanLinks({
	point: { benchmark },
	pricing: { plan, allowance },
}: PlanPointProps) {
	const promotion = plan.promotionByFamily[benchmark.family];
	return (
		<>
			<PlanSources plan={plan} basis={allowance.basis} />
			{promotion && (
				<PlanSource plan={plan} href={promotion.url}>
					Promo source
				</PlanSource>
			)}
		</>
	);
}

/** The plan's figures count a promotion that will end. */
function PromotionNote({ promotion }: { promotion: Promotion }) {
	return (
		<p className="mt-1.5 text-muted">
			<b className="font-bold text-fg">
				Promo until {formatDay(promotion.endsOn)}:
			</b>{" "}
			{promotion.summary}.
		</p>
	);
}

/** The point's score, cost, and the token and time figures it has. */
function PointMetrics({
	point,
	view,
}: {
	point: ValuePoint;
	view: BenchmarkView;
}) {
	const rows = pointMetricRows([point], view).flatMap((row) => {
		const value = row.value(point);
		return value === null
			? []
			: [{ label: row.label, formatted: row.format(value) }];
	});
	return (
		<PerTaskTable
			heads={
				<th scope="col" className="pb-1 text-right font-normal">
					<span className="sr-only">Value</span>
				</th>
			}
		>
			{rows.map((row) => (
				<tr key={row.label}>
					<th scope="row" className={ROW_LABEL_CLASS}>
						{row.label}
					</th>
					<td className={FIGURE_CLASS}>{row.formatted}</td>
				</tr>
			))}
		</PerTaskTable>
	);
}

/** Whether the next point pressed is held against the pin, and the action
 * that makes it so. */
export type CompareNext = { armed: boolean; toggle: () => void };

/**
 * How to hold another point against the pin: Shift-click with a mouse, or,
 * on touch, which has no Shift, a button that makes the next tap hold.
 */
function CompareHint({ compare }: { compare: CompareNext }) {
	return (
		<>
			<p className="mt-1.5 hidden text-muted pointer-fine:block">
				Shift-click or Shift+Enter another point to keep the comparison
			</p>
			<button
				type="button"
				aria-pressed={compare.armed}
				onClick={compare.toggle}
				className="action pointer-events-auto mt-1 -mb-1.5 hidden min-h-11 items-center aria-pressed:no-underline pointer-coarse:flex"
			>
				{compare.armed ? "Tap another point to compare" : "Compare with…"}
			</button>
		</>
	);
}

function CloseButton({ onClose }: { onClose: () => void }) {
	return (
		<button
			type="button"
			aria-label="Close details"
			onClick={onClose}
			className="action pointer-events-auto min-h-8 shrink-0 cursor-pointer pointer-coarse:min-h-11"
		>
			Close
		</button>
	);
}
