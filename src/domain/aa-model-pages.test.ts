import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	type CatalogPlace,
	readAaModelPages as readAaModelPagesEffect,
} from "./aa-model-pages";
import {
	modelRecord,
	pageOf,
	scoredRecord,
	type Fixture,
} from "./aa-test-pages";

function readAaModelPages(...args: Parameters<typeof readAaModelPagesEffect>) {
	return Effect.runSync(readAaModelPagesEffect(...args));
}

function page(...records: Fixture[]) {
	return pageOf(records.map(scoredRecord));
}

/** Each record's slug and the place it fills. */
function placesOf(pages: string[], catalog: CatalogPlace[] = []) {
	return readAaModelPages(pages, catalog).map(
		({ record, family, effort }) => `${record.slug} → ${family}@${effort}`,
	);
}

function place(family: string, effort: string): CatalogPlace {
	return {
		family,
		effort,
	};
}

describe("readAaModelPages places", () => {
	it("files a record under its release and its own named effort", () => {
		expect(
			placesOf([page({ release: "gpt-oss-120b", effort: "low", score: 1 })]),
		).toEqual(["gpt-oss-120b-low → gpt-oss-120b@low"]);
	});

	it("files a model that does not reason under none", () => {
		expect(
			placesOf([page({ release: "hy3", reasons: false, score: 1 })]),
		).toEqual(["hy3 → hy3@none"]);
	});

	it("files an unnamed reasoning model under default when the catalog has no reasoning place for it", () => {
		expect(placesOf([page({ release: "step-5", score: 1 })])).toEqual([
			"step-5 → step-5@default",
		]);
		expect(
			placesOf([page({ release: "beta", score: 1 })], [place("beta", "none")]),
		).toEqual(["beta → beta@default"]);
	});

	it("files a family's only reasoning record under the catalog's only reasoning place, whatever its effort", () => {
		const pages = [
			page(
				{ release: "glm", score: 1 },
				{ release: "glm", slug: "glm-non-reasoning", reasons: false, score: 1 },
			),
		];
		expect(
			placesOf(pages, [place("glm", "max"), place("glm", "none")]),
		).toEqual(["glm → glm@max", "glm-non-reasoning → glm@none"]);
	});
});

describe("readAaModelPages unnamed efforts", () => {
	it("files an unnamed reasoning model under default beside a named one, though the catalog lists only the named one", () => {
		const pages = [
			page(
				{ release: "kimi", score: 1 },
				{ release: "kimi", effort: "high", score: 1 },
			),
		];
		expect(placesOf(pages, [place("kimi", "high")])).toEqual([
			"kimi → kimi@default",
			"kimi-high → kimi@high",
		]);
	});

	it("files an unnamed reasoning model under default when the catalog has several reasoning places", () => {
		const catalog = [place("beta", "low"), place("beta", "high")];
		expect(placesOf([page({ release: "beta", score: 1 })], catalog)).toEqual([
			"beta → beta@default",
		]);
	});
});

describe("readAaModelPages pages", () => {
	it("reads a model several pages embed once", () => {
		const alpha = { release: "alpha", effort: "max", score: 1 };
		expect(placesOf([page(alpha), page(alpha)])).toEqual([
			"alpha-max → alpha@max",
		]);
	});

	it("stops when two pages read one model differently", () => {
		expect(() =>
			placesOf([
				page({ release: "alpha", score: 0.5 }),
				page({ release: "alpha", score: 0.6 }),
			]),
		).toThrow(/disagree on alpha/);
	});

	it("reads identical model records on the same page once", () => {
		const alpha = scoredRecord({ release: "alpha", score: 1 }, 0);
		expect(placesOf([pageOf([alpha, alpha])])).toEqual([
			"alpha → alpha@default",
		]);
	});

	it("stops when records on the same page read one model differently", () => {
		const alpha = scoredRecord({ release: "alpha", score: 1 }, 0);
		expect(() =>
			placesOf([pageOf([alpha, { ...alpha, omniscience: 0.5 }])]),
		).toThrow(/disagree on alpha/);
	});
});

describe("readAaModelPages weighted costs", () => {
	it("reads a model once regardless of weighted cost entry order", () => {
		const record = modelRecord();
		const cost = record.intelligenceIndexCostPerTask;
		const evaluations = [
			...cost.evaluations,
			{ slug: "omniscience", weightedCostPerTask: 2 },
			...cost.evaluations,
		];
		const first = {
			...record,
			intelligenceIndexCostPerTask: { ...cost, evaluations },
		};
		const reordered = {
			...record,
			intelligenceIndexCostPerTask: {
				...cost,
				evaluations: evaluations.toReversed(),
			},
		};
		expect(placesOf([pageOf([first]), pageOf([reordered])])).toEqual([
			"claude-sonnet-5-5 → claude-sonnet-5-5@max",
		]);
	});

	it("stops when weighted cost entries differ in weight or multiplicity", () => {
		const record = modelRecord();
		expect(() =>
			placesOf([
				pageOf([record]),
				pageOf([modelRecord({ weightedCosts: [1, 2, 3, 4, 5, 6, 7, 8, 9] })]),
			]),
		).toThrow(/disagree on claude-sonnet-5-5/);

		const cost = record.intelligenceIndexCostPerTask;
		const duplicated = {
			...record,
			intelligenceIndexCostPerTask: {
				...cost,
				evaluations: [...cost.evaluations, ...cost.evaluations],
			},
		};
		expect(() => placesOf([pageOf([record]), pageOf([duplicated])])).toThrow(
			/disagree on claude-sonnet-5-5/,
		);
	});
});

describe("readAaModelPages records", () => {
	it("stops on a page with no model records", () => {
		expect(() => placesOf([pageOf([])])).toThrow(/No model records/);
	});

	it("does not read a nested creator as a model", () => {
		expect(
			readAaModelPages([page({ release: "alpha", score: 1 })], []).map(
				({ record }) => record.creator,
			),
		).toEqual([{ slug: "lab", name: "Lab" }]);
	});

	it("stops on a record missing a field the importers read", () => {
		const { name: _, ...nameless } = scoredRecord(
			{ release: "alpha", score: 1 },
			0,
		);
		const failure = Effect.runSync(
			Effect.flip(readAaModelPagesEffect([pageOf([nameless])], [])),
		);
		expect(String(failure)).toMatch(/name/);
	});
});
