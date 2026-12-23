import { fireEvent, screen } from "@testing-library/react";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { leaderboards, plans } from "#/data";
import type { ValueLine, ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { buildSeries, type Series } from "#/lib/series";

export const point: ValuePoint = {
	lineKey: "example@api",
	score: 40,
	costPerTaskUsd: 1,
	benchmark: {
		...leaderboards.intelligence.models[0],
		score: 40,
		costPerTaskUsd: 1,
	},
	pricing: { kind: "api" },
};
export const benchmark = BENCHMARK_VIEWS.intelligence;

/** The lines through `points`, each point on the line its key names. */
export function seriesThrough(points: readonly ValuePoint[]) {
	const lines = [...Map.groupBy(points, (p) => p.lineKey).values()].flatMap(
		([first, ...rest]): ValueLine[] =>
			first
				? [
						{
							key: first.lineKey,
							family: first.benchmark.family,
							pricing: first.pricing,
							points: [first, ...rest],
						},
					]
				: [],
	);
	return buildSeries(lines);
}

/** The chart's series through `points`, which must hold one. */
export function drawnThrough(
	points: readonly ValuePoint[],
): NonEmptyReadonlyArray<Series> {
	const [first, ...rest] = seriesThrough(points);
	if (!first) throw new Error("a chart draws at least one series");
	return [first, ...rest];
}

/** An API point of the nth family in the fixture, on that family's line. */
export function apiPoint(
	n: number,
	score: number,
	costPerTaskUsd: number,
	id = "",
) {
	const { models } = leaderboards.intelligence;
	const family = [...new Set(models.map((m) => m.family))][n];
	const model = models.find((m) => m.family === family);
	if (!model) throw new Error(`fixture needs ${n + 1} families`);
	return {
		lineKey: `${family}@api`,
		score,
		costPerTaskUsd,
		benchmark: {
			...model,
			id: `${model.id}${id}`,
			effortLabel: `${model.effortLabel}${id}`,
			score,
			costPerTaskUsd,
		},
		pricing: { kind: "api" },
	} satisfies ValuePoint;
}

export function pointLabelOf(p: ValuePoint) {
	return `${familyName(p.benchmark.family)} · API, ${p.benchmark.effortLabel},`;
}

/** `p` on a subscription plan's line instead of its API line. */
export function onPlan(p: ValuePoint): ValuePoint {
	const [plan] = plans;
	if (!plan) throw new Error("fixture needs a plan");
	return {
		...p,
		lineKey: `${p.benchmark.family}@${plan.id}`,
		pricing: {
			kind: "plan",
			plan,
			allowance: {
				apiUsd: 50,
				capApiUsd: 100,
				basis: "estimated",
				source: "estimate",
				by: "Theo",
				share: 0.5,
				fillsFaster: null,
			},
			valueMultiple: 30,
		},
	};
}

export function tag(p: ValuePoint) {
	return screen.getByRole("button", {
		name: `Highlight ${familyName(p.benchmark.family)}`,
	});
}
export function pointButton(p: ValuePoint) {
	return screen.getByRole("button", {
		name: new RegExp(`^${pointLabelOf(p)}`),
	});
}
export function escape() {
	return fireEvent.keyDown(window, { key: "Escape" });
}
