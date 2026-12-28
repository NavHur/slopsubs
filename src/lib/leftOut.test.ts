import { describe, expect, it } from "vite-plus/test";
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
import { familyName } from "./families";
import { ANY_FAMILIES } from "./fit";
import { leftOut } from "./leftOut";
import { eitherOf } from "./verdictCopy";

const chosen = { any: false };
const unknown = plan("Unknown", { vendor: "Other", families: [opus, fable] });

describe("the plans left out of a week", () => {
	it("are grouped by reason, a vendor's several under its name", () => {
		const pro2 = { ...pro, id: unknown.id, label: "pro 2" };
		const lone = plan("Lone", { vendor: "Third" });
		const result = ranked(
			recommend([pro, pro2, lone, unknown], apiUsd(100, [fable])),
		);
		expect(leftOut(result, chosen)).toEqual([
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
		expect(leftOut(result, chosen)).toEqual([
			`Without ${familyName(opus)} at this effort: Capped.`,
		]);
	});

	it("list the ones over the budget, but not the one the answer names", () => {
		const week = { ...apiUsd(100, [opus]), monthlyBudgetUsd: 10 };
		expect(leftOut(ranked(recommend([pro, max], week)), chosen)).toEqual([
			"Over your budget: max.",
		]);
		expect(leftOut(ranked(recommend([pro], week)), chosen)).toEqual([]);
	});

	it("are none when every plan is weighed", () => {
		expect(
			leftOut(ranked(recommend([pro], apiUsd(100, [opus]))), chosen),
		).toEqual([]);
	});
});

it("names the flagships a plan runs none of, for a week of any of them", () => {
	const none = plan("None", { families: [] });
	const any = { kind: "any" as const, families: [opus, fable] };
	const dollars = { ...apiUsd(100, []), models: any };
	expect(leftOut(ranked(recommend([none], dollars)), { any: true })).toEqual([
		`Without ${eitherOf(ANY_FAMILIES.map(familyName))}: None.`,
	]);
	const counted = { ...tasks(10, []), models: any };
	expect(leftOut(ranked(recommend([none], counted)), { any: true })).toEqual([
		`Without ${eitherOf([opus, fable].map(familyName))} at this effort: None.`,
	]);
});
