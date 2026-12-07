import type { FamilyId, Plan, PlanId } from "#/domain/model";
import { type TimedPoint, timedPoints } from "#/domain/tradeoffs";
import type { ValueLine, ValuePoint } from "#/domain/value";
import { familyColor, familyName } from "#/lib/families";

/**
 * Point shapes for subscription plans, handed out in the order the checked
 * plans that draw a line come. The circle is API's alone, on a dashed line,
 * so no plan shares it.
 * ceiling: plans past the fifth reuse shapes; add more if people often
 * compare that many at once.
 */
const PLAN_MARKERS = [
	"square",
	"diamond",
	"triangle",
	"triangle-down",
	"cross",
] as const;
export type PointMarker = "circle" | (typeof PLAN_MARKERS)[number];

/** A pricing's identity: "api", or the subscription plan's id. */
export type PricingId = PlanId | "api";

/** How a line is paid for, and how the chart draws that. */
export type PricingStyle = {
	id: PricingId;
	/** "API", or the subscription plan's label. */
	label: string;
	isApi: boolean;
	marker: PointMarker;
	/** Stroke width of the pricing's line, and of its key swatch. */
	lineWidth: number;
};

/** One line on the chart: a model under one pricing, styled as the page
 * draws it. The trade-off chart draws only a line's timed points. */
export type Series<Point extends ValuePoint = ValuePoint> = {
	/** The line's key. */
	id: string;
	/** Lowest effort first. */
	points: readonly [Point, ...Point[]];
	/** "Haiku 5.5 · Claude Ultra" */
	label: string;
	modelId: FamilyId;
	color: string;
	pricing: PricingStyle;
};

/** Every line of one model; it gets one label and one legend entry. */
export type ModelGroup = {
	id: FamilyId;
	name: string;
	color: string;
	/** A model exists on the chart only through its lines, so never empty. */
	series: [Series, ...Series[]];
};

/** Dash pattern of API lines, which keep a hollow marker. */
export const API_DASH = "3 4";

const API_STYLE: PricingStyle = {
	id: "api",
	label: "API",
	isApi: true,
	marker: "circle",
	lineWidth: 1.25,
};

/** Hands each plan the next marker the first time it is asked for one, so the
 * same lines always give the same markers. */
function planStyles(): (plan: Plan) => PricingStyle {
	const styles = new Map<PlanId, PricingStyle>();
	return (plan) => {
		const known = styles.get(plan.id);
		if (known) return known;
		const style: PricingStyle = {
			id: plan.id,
			label: plan.label,
			isApi: false,
			marker: PLAN_MARKERS[styles.size % PLAN_MARKERS.length],
			lineWidth: 2,
		};
		styles.set(plan.id, style);
		return style;
	};
}

export function buildSeries(lines: readonly ValueLine[]): Series[] {
	const planStyle = planStyles();
	return lines.map(({ key, family, pricing, points }) => {
		const style = pricing.kind === "api" ? API_STYLE : planStyle(pricing.plan);
		return {
			id: key,
			points,
			label: `${familyName(family)} · ${style.label}`,
			modelId: family,
			color: familyColor(family),
			pricing: style,
		};
	});
}

export function groupByModel(series: readonly Series[]): ModelGroup[] {
	const groups = new Map<FamilyId, ModelGroup>();
	for (const s of series) {
		const group = groups.get(s.modelId);
		if (group) {
			group.series.push(s);
			continue;
		}
		groups.set(s.modelId, {
			id: s.modelId,
			name: familyName(s.modelId),
			color: s.color,
			series: [s],
		});
	}
	return [...groups.values()];
}

/** Each series cut to its timed points, keeping its style; a series with
 * none is left out. */
export function timedSeries(series: readonly Series[]): Series<TimedPoint>[] {
	return series.flatMap((s) => {
		const [first, ...rest] = timedPoints(s.points);
		return first ? [{ ...s, points: [first, ...rest] }] : [];
	});
}

/** How each pricing on the chart is drawn, in the order its lines appear. */
export function pricingStyles(
	series: readonly Series[],
): Map<PricingId, PricingStyle> {
	return new Map(series.map((s) => [s.pricing.id, s.pricing]));
}

/** The model's line end furthest right, where its label's leader line starts. */
export function modelEnd(model: ModelGroup): ValuePoint {
	const lineEnd = (s: Series) => s.points[s.points.length - 1];
	return model.series
		.map(lineEnd)
		.reduce(
			(a, b) => (b.costPerTaskUsd > a.costPerTaskUsd ? b : a),
			lineEnd(model.series[0]),
		);
}
