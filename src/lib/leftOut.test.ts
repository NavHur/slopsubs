import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import {
	apiUsd,
	fable,
	max,
	opus,
	plan,
	pro,
	ranked,
	recommend,
	reported,
	tasks,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { familyName } from "./families";
import { leftOut } from "./leftOut";

/** A week that one model runs. */
function weekOf(model: FamilyId) {
	return { models: [model], split: false };
}
const unknown = plan("Unknown", { vendor: "Other", families: [opus, fable] });

describe("the plans left out of a week", () => {
	it("are grouped by reason, a vendor's several under its name", () => {
		const pro2 = { ...pro, id: unknown.id, label: "pro 2" };
		const lone = plan("Lone", { vendor: "Third" });
		const result = ranked(
			recommend([pro, pro2, lone, unknown], apiUsd(100, [fable])),
		);
		expect(leftOut(result, weekOf(fable))).toEqual([
			`Without ${familyName(fable)}: Anthropic (2 plans), Lone.`,
			"With no known cap yet: Unknown.",
		]);
	});

	it("say when a plan has the model but not at the week's effort", () => {
		const capped = plan("Capped", {
			reportedCap: reported({ [opus]: 300 }),
			maxEffortByFamily: { [opus]: "medium" },
		});
		const result = ranked(recommend([capped], tasks(10, [opus])));
		expect(leftOut(result, weekOf(opus))).toEqual([
			`Without ${familyName(opus)} at this effort: Capped.`,
		]);
	});

	it("list the ones over the budget, but not one that the page shows", () => {
		const week = { ...apiUsd(100, [opus]), monthlyBudgetUsd: 10 };
		const result = ranked(recommend([pro, max], week));
		expect(leftOut(result, weekOf(opus), [pro])).toEqual([
			"Over your budget: max.",
		]);
	});

	it("are none when every plan is weighed", () => {
		const result = ranked(recommend([pro], apiUsd(100, [opus])));
		expect(leftOut(result, weekOf(opus))).toEqual([]);
	});

	it("don't name a plan that the page shows, whatever it lacks", () => {
		const lone = plan("Lone", { vendor: "Third" });
		const week = { ...apiUsd(100, [fable]), monthlyBudgetUsd: 50 };
		const result = ranked(recommend([pro, lone, unknown, max], week));
		const listed = [pro, unknown, max];
		expect(leftOut(result, weekOf(fable), listed)).toEqual([
			`Without ${familyName(fable)}: Lone.`,
		]);
	});
});

describe("a week that any of several models may run", () => {
	const none = plan("None", { families: [] });
	const inputs = { models: [opus, fable], split: false };
	const any = { kind: "any" as const, families: inputs.models };

	it("leaves out a plan that runs none of them", () => {
		const week = { ...apiUsd(100, []), models: any };
		expect(leftOut(ranked(recommend([none], week)), inputs)).toEqual([
			"Without any of your models: None.",
		]);
	});

	it("names the ones that count when some have no cost", () => {
		const other = familyId("unpriced");
		const more = { ...inputs, models: [...inputs.models, other] };
		const families = more.models;
		const week = { ...tasks(10, []), models: { ...any, families } };
		const uncosted = plan("Uncosted", { families: [other] });
		const result = ranked(recommend([none, uncosted], week));
		expect(leftOut(result, more)).toEqual([
			`Without ${familyName(opus)} or ${familyName(fable)}: None.`,
			"With no cost for their models on this benchmark: Uncosted.",
		]);
	});
});
