import { describe, expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { plan } from "#/domain/recommend-test-fixtures";
import { brandsOf } from "./brands";

/** Each brand as the list shows it: its name, its tool and its plans. */
function shown(all: Parameters<typeof brandsOf>[0]) {
	return brandsOf(all).map(({ name, tool, plans: group }) => ({
		name,
		tool,
		plans: group.map(({ short }) => short),
	}));
}

describe("the brands in the plan list", () => {
	it("carry the words that a vendor's plans share, cheapest plan first", () => {
		const vendor = "Codex";
		const all = [
			plan("ChatGPT Pro 200", { vendor, monthlyPriceUsd: 200 }),
			plan("ChatGPT Plus", { vendor }),
			plan("ChatGPT Pro 100", { vendor, monthlyPriceUsd: 100 }),
		];
		expect(shown(all)).toEqual([
			{ name: "ChatGPT", tool: "Codex", plans: ["Plus", "Pro 100", "Pro 200"] },
		]);
	});

	it("name the tool only when that says something else", () => {
		const all = [
			plan("Copilot Pro", { vendor: "Copilot" }),
			plan("Copilot Max", { vendor: "Copilot", monthlyPriceUsd: 100 }),
			plan("MiniMax Go", { vendor: "MiniMax Code" }),
		];
		expect(shown(all)).toEqual([
			{ name: "Copilot", tool: null, plans: ["Pro", "Max"] },
			{ name: "MiniMax", tool: null, plans: ["Go"] },
		]);
	});

	it("keep a whole name apart when the plans share no word", () => {
		const vendor = "Acme";
		const all = [plan("Basic", { vendor }), plan("Full Pro", { vendor })];
		expect(shown(all)).toEqual([
			{ name: "Acme", tool: null, plans: ["Basic", "Full Pro"] },
		]);
	});
});

it("lists each of the site's plans once, under a name that reads whole", () => {
	const brands = brandsOf(plans);
	const listed = brands.flatMap((brand) => brand.plans);
	expect(new Set(listed.map((each) => each.plan))).toEqual(new Set(plans));
	expect(listed).toHaveLength(plans.length);
	for (const { name, plans: group } of brands)
		for (const { plan: one, short } of group)
			expect([`${name} ${short}`, short]).toContain(one.label);
});

it("lists the brands from A to Z", () => {
	const names = brandsOf(plans).map(({ name }) => name);
	expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, "en")));
});
