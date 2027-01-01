import { Effect, Schema } from "effect";
import { afterEach, expect, it, vi } from "vite-plus/test";
import {
	catalogPoint,
	priorRow,
} from "../src/domain/aa-task-figures-test-fixtures.ts";
import {
	AaEvalsDatasetSchema,
	ChartDataSchema,
	type Effort,
	type Release,
} from "../src/domain/model.ts";
import { chartData } from "./build-plans.ts";

const FAMILY = "deepseek-v4-1-flash";
const RECORDED = { name: "DeepSeek V4.1 Flash 1214", released: "2026-12-14" };
const NEWER = { name: "DeepSeek V4.2 Flash", released: "2027-01-05" };
const FETCHED_AT = "2027-01-06T00:00:00.000Z";

afterEach(() => {
	vi.restoreAllMocks();
});

/** The families charted and warnings printed for a row recorded at one release
 * when the catalog lists another, or the same one, at max. */
function build(release: Release, listed: Release, effort: Effort = "max") {
	const warn = vi.spyOn(console, "warn").mockReturnValue();
	const point = { ...catalogPoint(FAMILY), ...listed };
	const aaEvals = Schema.decodeUnknownSync(AaEvalsDatasetSchema)({
		fetchedAt: FETCHED_AT,
		source: "test",
		taskCounts: {},
		evals: ["omniscience"],
		rows: [priorRow({ family: FAMILY, effort, release })],
	});
	const chart = Schema.decodeUnknownSync(ChartDataSchema)(
		Effect.runSync(
			chartData({
				plans: [{ families: [point.family] }],
				dataset: {
					fetchedAt: FETCHED_AT,
					source: "test",
					frontier: {},
					models: [point],
				},
				frontierCode: { fetchedAt: FETCHED_AT, source: "test", rows: [] },
				aaEvals,
				catalog: new Map([[FAMILY, [point]]]),
			}),
		),
	);
	return {
		charted: chart.leaderboards.omniscience.models.map((m) => m.family),
		warnings: warn.mock.calls.flat(),
	};
}

it("leaves a row of a replaced release off the charts", () => {
	const { charted, warnings } = build(RECORDED, NEWER);
	expect(charted).toEqual([]);
	expect(warnings).toEqual([
		expect.stringContaining(`${FAMILY}@max eval rows out of the charts`),
	]);
});

it("charts a row of the release the catalog lists", () => {
	expect(build(RECORDED, RECORDED)).toEqual({
		charted: [FAMILY],
		warnings: [],
	});
});

it("stops on a row at a place the catalog does not list", () => {
	expect(() => build(RECORDED, RECORDED, "low")).toThrow(
		`No catalog model for ${FAMILY}@low`,
	);
});
