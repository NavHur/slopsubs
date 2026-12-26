import { Effect, Schema } from "effect";
import { afterEach, expect, it, vi } from "vite-plus/test";
import {
	catalogPoint,
	priorRow,
} from "../src/domain/aa-task-figures-test-fixtures.ts";
import {
	AaEvalsDatasetSchema,
	ChartDataSchema,
	type Release,
} from "../src/domain/model.ts";
import { chartData } from "./build-plans.ts";

// A family of the frozen table, at the release it records.
const FAMILY = "deepseek-v4-1-flash";
const FROZEN = { name: "DeepSeek V4.1 Flash 1214", released: "2026-12-14" };
const NEWER = { name: "DeepSeek V4.2 Flash", released: "2027-01-05" };
const FETCHED_AT = "2027-01-06T00:00:00.000Z";

const { release: _, ...unrecorded } = priorRow({ family: FAMILY });

afterEach(() => {
	vi.restoreAllMocks();
});

/** The families charted and warnings printed for a row under a catalog release. */
function build(
	row: typeof unrecorded & { release?: Release },
	listed: Release,
	family = FAMILY,
) {
	const warn = vi.spyOn(console, "warn").mockReturnValue();
	const point = { ...catalogPoint(family), ...listed };
	const aaEvals = Schema.decodeUnknownSync(AaEvalsDatasetSchema)({
		fetchedAt: FETCHED_AT,
		source: "test",
		evals: ["omniscience"],
		rows: [row],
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
				catalog: new Map([[family, [point]]]),
			}),
		),
	);
	return {
		charted: chart.leaderboards.omniscience.models.map((m) => m.family),
		warnings: warn.mock.calls.flat(),
	};
}

it.each([
	["a recorded", { ...unrecorded, release: FROZEN }],
	["a frozen-table", unrecorded],
])("leaves %s row of a replaced release off the charts", (_kind, row) => {
	const { charted, warnings } = build(row, NEWER);
	expect(charted).toEqual([]);
	expect(warnings).toEqual([
		expect.stringContaining(`${FAMILY}@max eval rows out of the charts`),
	]);
});

it("leaves a row of no known release off the charts", () => {
	const row = { ...unrecorded, family: "listed-later" };
	expect(build(row, NEWER, "listed-later").charted).toEqual([]);
});

it("charts an unrecorded row whose frozen release the catalog still lists", () => {
	expect(build(unrecorded, FROZEN)).toEqual({
		charted: [FAMILY],
		warnings: [],
	});
});

it.each([
	["the frozen table's", FROZEN],
	["a later", NEWER],
])(
	"charts a row recorded at %s release the catalog lists",
	(_kind, release) => {
		expect(build({ ...unrecorded, release }, release)).toEqual({
			charted: [FAMILY],
			warnings: [],
		});
	},
);
