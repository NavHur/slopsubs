import { cn } from "cn";
import { useLayoutEffect, useRef, useState } from "react";
import type { Promotion } from "#/domain/model";
import type { Pricing, ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { familyColor, familyLabId, familyName } from "#/lib/families";
import {
	formatApiComparison,
	formatCapShare,
	formatDay,
	formatFasterFill,
	formatUsd,
} from "#/lib/format";
import { ProviderLogo } from "../ProviderLogo";
import { ColorDot } from "./ColorDot";
import { type Box, type Point, type Rect, tooltipPlacement } from "./geometry";
import { PointComparison, pointMetricRows } from "./PointComparison";

/**
 * The element's border box, or null before its first layout. Measured after
 * every render, before paint, so new contents never show at the old spot.
 */
function useBorderBox<T extends HTMLElement>() {
	const ref = useRef<T>(null);
	const [box, setBox] = useState<Box | null>(null);
	// oxlint-disable-next-line react-hooks/exhaustive-deps -- runs after every render on purpose; the size check stops the loop
	useLayoutEffect(() => {
		const node = ref.current;
		if (!node) return;
		const { offsetWidth: width, offsetHeight: height } = node;
		if (box?.width !== width || box?.height !== height) {
			setBox({ width, height });
		}
	});
	return [ref, box] as const;
}

/**
 * How a plan point compares with paying per token. The notes say when the
 * model's weekly quota is smaller: held to part of the cap, or filling it
 * faster per API dollar than the plan's other models.
 */
function PlanPricing({
	pricing,
	apiCostPerTaskUsd,
}: {
	pricing: Extract<Pricing, { kind: "plan" }>;
	apiCostPerTaskUsd: number;
}) {
	const { allowance, plan } = pricing;
	const { share, fillsFaster } = allowance;
	const cap = formatCapShare(share);
	const creditSource =
		plan.allowanceKind === "credit" && allowance.basis === "published"
			? allowance.source
			: null;
	return (
		<>
			<p className="mt-2 border-t border-line pt-2">
				<span className="font-medium text-fg">
					{formatApiComparison(pricing.valueMultiple)}
				</span>{" "}
				<span className="text-muted tabular-nums">
					({formatUsd(apiCostPerTaskUsd)})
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

/** A plotted point paired with its position in the chart. */
export type AnchoredPoint = { point: ValuePoint; at: Point };

/**
 * Details of one point, docked in a corner of `plot`. It never covers its own
 * point (nor the compared pinned point when a corner allows), and pointer
 * events pass through to any points it covers. With a `selected` point, its figures sit
 * beside the selected one's for comparison.
 */
export function PointTooltip({
	shown,
	selected,
	plot,
	bounds,
	pinned,
	onClose,
	view,
}: {
	/** The active point and its position in the chart. */
	shown: AnchoredPoint;
	/** The pinned point this one is compared with, if another is pinned. */
	selected: AnchoredPoint | null;
	/** The plot area inside the axes and label column; the card docks in its corners. */
	plot: Rect;
	/** The chart's size; the tooltip stays inside it when it can. */
	bounds: Box;
	/** Only pinned details have interactive controls. */
	pinned: boolean;
	onClose: () => void;
	/** The plotted benchmark, which names, formats and sources the score. */
	view: BenchmarkView;
}) {
	const [ref, box] = useBorderBox<HTMLDivElement>();
	// Hidden for the one layout before its size is known.
	const placement =
		box &&
		tooltipPlacement({
			anchor: shown.at,
			avoid: selected?.at ?? null,
			tooltip: box,
			plot,
			bounds,
		});
	return (
		<div
			ref={ref}
			className={cn(
				"pointer-events-none absolute z-10 max-w-[calc(100%-16px)] rounded-md border border-line bg-panel px-3 pt-1.5 pb-2.5 text-[12px] leading-5 shadow-[0_8px_24px_rgb(0_0_0/0.35)]",
				selected ? "w-[28rem]" : "w-64",
			)}
			style={placement ?? { left: 0, top: 0, visibility: "hidden" }}
		>
			<PointHeader point={shown.point} pinned={pinned} onClose={onClose} />
			{selected ? (
				<PointComparison
					selected={selected.point}
					hovered={shown.point}
					view={view}
				/>
			) : (
				<PointSummary point={shown.point} view={view} pinned={pinned} />
			)}
		</div>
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
	const { benchmark, pricing } = point;
	return (
		<>
			<div className="flex min-h-7 items-center justify-between gap-2">
				<div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-fg">
					<ColorDot color={familyColor(benchmark.family)} />
					<ProviderLogo lab={familyLabId(benchmark.family)} size={16} />
					<span className="truncate">{familyName(benchmark.family)}</span>
				</div>
				{pinned && <CloseButton onClose={onClose} />}
			</div>
			<p className="text-muted">
				{benchmark.effortLabel} ·{" "}
				{pricing.kind === "api" ? "Pay per token (API)" : pricing.plan.label}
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
	const promotion = planPromotion(point);
	const source = view.pointSource(benchmark);
	return (
		<>
			<PointMetrics point={point} view={view} />
			{pricing.kind === "plan" && (
				<PlanPricing
					pricing={pricing}
					apiCostPerTaskUsd={benchmark.costPerTaskUsd}
				/>
			)}
			{promotion && <PromotionNote promotion={promotion} />}
			<a
				href={source.url}
				target="_blank"
				rel="noreferrer"
				className={cn(
					pinned && "pointer-events-auto",
					"mt-1.5 inline-block text-muted underline decoration-dotted underline-offset-2 hover:text-fg",
				)}
			>
				{source.name}
			</a>
		</>
	);
}

/** The promo behind a plan point's figures; API points have none. */
function planPromotion({ benchmark, pricing }: ValuePoint) {
	if (pricing.kind !== "plan") return undefined;
	return pricing.plan.promotionByFamily[benchmark.family];
}

/** The plan's figures count a promotion that will end. */
function PromotionNote({ promotion }: { promotion: Promotion }) {
	return (
		<p className="mt-1.5 text-muted">
			<span className="font-medium text-fg">
				Promo until {formatDay(promotion.endsOn)}:
			</span>{" "}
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
		<table className="mt-2 w-full tabular-nums">
			<thead>
				<tr className="border-b border-line align-bottom">
					<th
						scope="col"
						className="pb-1 text-left text-[11px] font-normal text-subtle"
					>
						Per task
					</th>
					<th scope="col" className="pb-1 text-right font-normal">
						<span className="sr-only">Value</span>
					</th>
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr key={row.label}>
						<th scope="row" className="pt-1 text-left font-normal text-muted">
							{row.label}
						</th>
						<td className="pt-1 pl-1 text-right whitespace-nowrap text-fg">
							{row.formatted}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

function CloseButton({ onClose }: { onClose: () => void }) {
	return (
		<button
			type="button"
			aria-label="Close details"
			onClick={onClose}
			className="pointer-events-auto -mr-1.5 grid size-7 shrink-0 place-items-center rounded text-muted hover:text-fg"
		>
			<svg
				width={14}
				height={14}
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth={2}
				strokeLinecap="round"
				aria-hidden="true"
			>
				<path d="M18 6 6 18M6 6l12 12" />
			</svg>
		</button>
	);
}
