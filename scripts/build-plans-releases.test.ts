import { Effect, Schema } from "effect";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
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

const warn = vi.fn<(message: string) => void>();

beforeEach(() => {
	vi.spyOn(console, "warn").mockImplementation(warn);
});

afterEach(() => {
	vi.restoreAllMocks();
	warn.mockReset();
});

/** The families charted and warnings printed for rows recorded at one release
 * when the catalog lists another, or the same one, at max. */
function build(
	release: Release,
	listed: Release,
	efforts: readonly Effort[] = ["max"],
) {
	const point = { ...catalogPoint(FAMILY), ...listed };
	const aaEvals = Schema.decodeUnknownSync(AaEvalsDatasetSchema)({
		fetchedAt: FETCHED_AT,
		source: "test",
		taskCounts: {},
		evals: ["omniscience"],
		rows: efforts.map((effort) =>
			priorRow({ family: FAMILY, effort, release }),
		),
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
	expect(() => build(RECORDED, RECORDED, ["low"])).toThrow(
		`No catalog model for ${FAMILY}@low`,
	);
});

it("warns about a replaced release before stopping on a missing place", () => {
	expect(() => build(RECORDED, NEWER, ["low", "max"])).toThrow(
		`No catalog model for ${FAMILY}@low`,
	);
	expect(warn.mock.calls.flat()).toEqual([
		expect.stringContaining(`${FAMILY}@max eval rows out of the charts`),
	]);
});
