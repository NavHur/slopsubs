import { describe, expect, it } from "vite-plus/test";
import {
	apiUsd,
	fable,
	max,
	opus,
	plan,
	pro,
	recommend,
	tasks,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { planValue } from "#/domain/value";
import { planLacks, plansToCompare, thinEdgeNote } from "./planLacks";

const unsized = plan("unsized", { families: [opus, fable] });
const dear = plan("dear", { ...pro, monthlyPriceUsd: 90 });

function lacksIn(
	plans: Parameters<typeof recommend>[0],
	week: Parameters<typeof recommend>[1],
) {
	const values = plans.map((each) => planValue(each, []));
	return planLacks(recommend(plans, week), values, week.monthlyBudgetUsd);
}

/** What these plans lack for a week of work on a $50 budget, by their names. */
function lacksOf(plans: Parameters<typeof recommend>[0], family = opus) {
	const week = { ...apiUsd(5, [family]), monthlyBudgetUsd: 50 };
	const lacks = lacksIn(plans, week);
	return plans.map(({ id }) => lacks.get(id) ?? null);
}

describe("what a plan in the list lacks", () => {
	it("is nothing when it can be weighed, whether it holds the week or not", () => {
		expect(lacksOf([pro])).toEqual([null]);
	});

	it("is its size, its price or the week's model", () => {
		expect(lacksOf([unsized, max])).toEqual(["size", "budget"]);
		expect(lacksOf([pro, unsized], fable)).toEqual(["models", "size"]);
	});

	it("is the first thing that rules it out when there are several", () => {
		const dearUnsized = { ...unsized, monthlyPriceUsd: 90 };
		expect(lacksOf([dearUnsized])).toEqual(["budget"]);
		expect(lacksOf([dear], fable)).toEqual(["models"]);
	});

	it("is a cost when nobody has one for the model it runs", () => {
		const other = familyId("unpriced");
		const own = plan("own", { families: [other] });
		const models = { kind: "any" as const, families: [opus, other] };
		const lacks = lacksIn([own], { ...tasks(10, []), models });
		expect(lacks.get(own.id)).toBe("cost");
	});

	it("is only its price or size when the week has no price", () => {
		const week = { ...tasks(5, [fable], "none"), monthlyBudgetUsd: 50 };
		expect([...lacksIn([pro, unsized, max], week)]).toEqual([
			[unsized.id, "size"],
			[max.id, "budget"],
		]);
	});
});

/** What there is to compare at one press for a week of Opus, among so many
 * plans that run it and one that doesn't. */
function offered(count: number) {
	const able = Array.from({ length: count }, (_, i) =>
		plan(`able-${i}`, { reportedCap: pro.reportedCap }),
	);
	const plans = [...able, plan("other", { families: [fable] })];
	const lacks = lacksIn(plans, apiUsd(5, [opus]));
	return plansToCompare(plans, lacks);
}

describe("the plans to compare at one press", () => {
	it("are all that lack nothing", () => {
		expect(offered(3)).toEqual(["able-0", "able-1", "able-2"]);
	});

	it("are none when there is one, or more than a page can show at once", () => {
		expect(offered(1)).toEqual([]);
		expect(offered(8)).toHaveLength(8);
		expect(offered(9)).toEqual([]);
	});
});

describe("the note on a thin edge", () => {
	it("gives only the reasons in the list", () => {
		expect(thinEdgeNote(lacksIn([pro], apiUsd(5, [opus])))).toBeNull();
		const one = lacksIn([pro, unsized], apiUsd(5, [opus]));
		expect(thinEdgeNote(one)).toBe("Thin edge: no known size.");
		const week = { ...apiUsd(5, [fable]), monthlyBudgetUsd: 50 };
		const several = lacksIn([pro, unsized, max], week);
		expect(thinEdgeNote(several)).toBe(
			"Thin edge: can't run your week, over your budget, or no known size.",
		);
	});
});
