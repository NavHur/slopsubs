import { act, renderHook } from "@testing-library/react";
import { vi } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { FamilyId } from "#/domain/model";
import { familyId } from "#/domain/test-ids";
import type { ValuePoint } from "#/domain/value";
import { type ChartFocus, useChartFocus } from "./chartFocus";
import type { RestingEmphasis } from "./chartFocus";

export const opus = familyId("claude-opus-5-5");
export const haiku = familyId("claude-haiku-5-5");
export const gpt = familyId("gpt-5");

/** A fresh point object each call, as every chart rebuild makes. */
export function point(family: FamilyId, effort = "low"): ValuePoint {
	return {
		lineKey: `${family}@api`,
		benchmark: {
			...leaderboards.intelligence.models[0],
			id: `${family}-${effort}`,
			family,
			score: 40,
			costPerTaskUsd: 1,
		},
		score: 40,
		costPerTaskUsd: 1,
		pricing: { kind: "api" },
	};
}

export const all = [opus, haiku, gpt];
export const points = all.map((family) => point(family));
export const [atOpus, atHaiku, atGpt] = points;

/** A chart with no element to be inert. */
export const noChart = { current: null };

export function mount(
	initial: readonly ValuePoint[],
	resting?: RestingEmphasis,
) {
	const hook = renderHook(
		(props) => useChartFocus(noChart, props.shown, resting),
		{ initialProps: { shown: initial } },
	);
	function focus() {
		return hook.result.current;
	}
	/** Runs `step` on the latest focus, as a click or key would. */
	function act$(step: (current: ChartFocus) => void) {
		act(() => step(focus()));
	}
	return {
		focus,
		act: act$,
		replot: (next: readonly ValuePoint[]) => hook.rerender({ shown: next }),
	};
}

export const keyboard = { currentTarget: { matches: () => true } };
export const enter = {
	key: "Enter",
	shiftKey: false,
	preventDefault: vi.fn<() => void>(),
};

/** Which of `families` have a solid tag. */
export function litTags(focus: ChartFocus, families: readonly FamilyId[]) {
	return families.filter((id) => focus.model(id).tagOpacity === 1);
}

export function pinnedModels(focus: ChartFocus, families: readonly FamilyId[]) {
	return families.filter((id) => focus.model(id).pinned);
}
