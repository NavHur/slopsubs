import { describe, expect, it } from "vite-plus/test";
import {
	fable,
	opus,
	plan,
	point,
	ranked,
	recommend,
	reported,
	sonnet,
	tasks,
} from "./recommend-test-fixtures";
import { familyId } from "./test-ids";

const step = familyId("step-5");
const kimi = familyId("kimi-k2-7-code");

const uncosted = { ...point(kimi, 0, "default"), costPerTaskUsd: null };
const points = [
	point(opus, 2),
	{ ...point(sonnet, 1), effort: "low" as const },
	point(step, 3, "default"),
	uncosted,
];

function week(
	families: Parameters<typeof tasks>[1],
	effort: Parameters<typeof tasks>[2],
) {
	return recommend([], tasks(10, families, effort), points);
}

describe("the Priced effort", () => {
	it("is the effort asked for, or a model's only one", () => {
		expect(week([opus, step], "high").priced).toEqual([
			{ family: opus, effort: "high" },
			{ family: step, effort: "default" },
		]);
	});

	it("is what a plan's effort limit is checked against", () => {
		const limited = plan("limited", {
			families: [step],
			reportedCap: reported({ [step]: 300 }),
			maxEffortByFamily: { [step]: "high" },
		});
		const result = ranked(
			recommend([limited], tasks(10, [step], "max"), points),
		);
		expect(result.gaps).toEqual([]);
		expect(result.fits).toHaveLength(1);
	});
});

describe("a week with no price", () => {
	it("says when a model has no cost at any effort", () => {
		expect(week([kimi, step], "high")).toEqual({
			kind: "unpriced",
			families: [{ family: kimi, lacks: "cost" }],
			priced: [{ family: step, effort: "default" }],
			workingEfforts: [],
		});
	});

	it("takes a cost of $0 for none, as nobody sells that model per token", () => {
		const free = [point(kimi, 0, "default"), point(step, 3, "default")];
		expect(recommend([], tasks(10, [kimi]), free)).toMatchObject({
			kind: "unpriced",
			families: [{ family: kimi, lacks: "cost" }],
		});
		const any = { kind: "any" as const, families: [kimi, step] };
		expect(
			recommend([], { ...tasks(10, []), models: any }, free).priced,
		).toEqual([{ family: step, effort: "default" }]);
	});

	it("names the efforts that would price every chosen model", () => {
		expect(week([sonnet, step], "high")).toMatchObject({
			families: [{ family: sonnet, lacks: "effort" }],
			workingEfforts: ["low"],
		});
		expect(week([sonnet, opus], "high")).toMatchObject({ workingEfforts: [] });
	});

	it("needs a price for only one of any flagship", () => {
		const anyWeek = {
			...tasks(10, [], "max"),
			models: { kind: "any" as const, families: [opus, sonnet, fable] },
		};
		expect(recommend([], anyWeek, points)).toMatchObject({
			kind: "unpriced",
			families: [{ lacks: "effort" }, { lacks: "effort" }, { lacks: "cost" }],
			workingEfforts: ["low", "high"],
		});
	});
});

describe("a week that any of several models may run", () => {
	const families = [opus, sonnet, kimi];
	const models = { kind: "any" as const, families };
	const anyWeek = { ...tasks(10, []), models };

	it("is priced on the ones with a cost, and says what the others lack", () => {
		expect(recommend([], anyWeek, points)).toMatchObject({
			kind: "ranked",
			priced: [{ family: opus, effort: "high" }],
			unpriced: [
				{ family: sonnet, lacks: "effort" },
				{ family: kimi, lacks: "cost" },
			],
		});
	});

	it("can't weigh a plan that runs only one without a cost", () => {
		const own = plan("own", { families: [fable, kimi] });
		const both = plan("both", {
			families: [opus, kimi],
			reportedCap: reported({ [opus]: 300 }),
		});
		const other = plan("other", { families: [fable] });
		const result = ranked(recommend([own, both, other], anyWeek, points));
		expect(result.fits.map((fit) => fit.plan.id)).toEqual(["both"]);
		expect(result.gaps).toMatchObject([
			{ plan: { id: "own" }, family: kimi, gap: "cost" },
			{ plan: { id: "other" }, family: opus, gap: "model" },
		]);
	});
});
