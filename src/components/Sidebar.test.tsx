import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { plans, samples } from "#/data";
import type { Plan } from "#/domain/model";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { FRONTIER_FAMILIES } from "#/lib/view";
import { FamilyList } from "./FamilyList";
import { PlanRows } from "./Sidebar";
import { planId } from "./testPlan";
import { vendorPromotions } from "./vendorPromotions";

const benchmarkName = BENCHMARK_VIEWS.frontiercode.tabLabel;
const [scored, unscored] = FRONTIER_FAMILIES;

function rows() {
	const html = renderToStaticMarkup(
		<FamilyList
			selected={[]}
			filters={null}
			isDefault
			coverage={{
				benchmarkName,
				scored: new Map([[scored, "plottable"]]),
			}}
			onSelect={vi.fn<() => void>()}
			onReset={vi.fn<() => void>()}
			onReveal={vi.fn<() => void>()}
		/>,
	);
	return html.split("<li>");
}

describe("FamilyList", () => {
	it("notes only the families with no score on the active benchmark", () => {
		const note = `No ${benchmarkName} score`;
		function rowOf(family: typeof scored) {
			return rows().find((row) => row.includes(`>${familyName(family)}<`));
		}
		expect(rowOf(unscored)).toContain(note);
		expect(rowOf(scored)).not.toContain(note);
	});
});

/** A plan whose vendor publishes an allowance for none of its models. */
const uncoveredPlan: Plan = {
	id: planId("uncovered-plan"),
	vendor: "Vendor",
	lab: "anthropic",
	label: "Uncovered",
	monthlyPriceUsd: 20,
	harnesses: ["Harness"],
	families: [scored],
	limits: "monthly allowance",
	includedApiCreditUsd: 0,
	allowanceKind: "rate-window",
	thirdPartyHarnessAllowed: false,
	confidence: "primary",
	sourceUrl: "https://example.com/pricing",
	reportedCap: null,
	publishedAllowance: {
		apiUsdPerMonthByFamily: { [unscored]: 100 },
		url: "https://example.com/allowance",
		basis: "Per-model monthly usage",
	},
	weeklyShareByFamily: {},
	maxEffortByFamily: {},
	promotionByFamily: {},
};

type View = ComponentProps<typeof PlanRows>["view"];

/** The plans list's markup, nothing checked, promo pricing on. */
function planRows(listed: readonly Plan[], view: Partial<View> = {}) {
	return renderToStaticMarkup(
		<PlanRows
			plans={listed}
			selected={[]}
			styles={new Map()}
			view={{ api: false, promos: true, ...view }}
			onToggle={vi.fn<() => void>()}
			onViewChange={vi.fn<() => void>()}
		/>,
	);
}

/** The markup of the row whose label is `label`. */
function rowLabelled(html: string, label: string) {
	return html.split("<li>").find((row) => row.includes(`>${label}<`));
}

describe("PlanRows", () => {
	it("links the Plus multiple to Theo and the Astra boost to OpenAI", () => {
		const html = planRows(plans.filter((plan) => plan.id === "chatgpt-plus"));
		expect(html).toMatch(
			/href="https:\/\/www.youtube.com[^>]+title="Theo: 10.5x[^>]+>/,
		);
		expect(html).toMatch(
			/href="https:\/\/help.openai.com[^>]+title="OpenAI gives GPT-6.3 Astra[^>]+>GPT-6.3 Astra 3×/,
		);
		expect(html).not.toMatch(/<a[^>]+aria-label=[^>]+>GPT-6.3 Astra 3×/);
	});

	it("says the API row follows the plans' models", () => {
		const html = planRows([uncoveredPlan], { api: true });
		expect(html).toContain("list price, plan models");
	});

	it("shows a dash, not Infinity, for a plan with no multiple", () => {
		const html = planRows([uncoveredPlan]);
		expect(rowLabelled(html, "Uncovered")).toContain(">—</a>");
		expect(html).not.toContain("Infinity");
	});

	it("labels credit plans, and only them", () => {
		const credit: Plan = {
			...uncoveredPlan,
			id: planId("credit-plan"),
			label: "Credits",
			allowanceKind: "credit",
		};
		const html = planRows([uncoveredPlan, credit]);
		expect(rowLabelled(html, "Credits")).toContain(">credit</span>");
		expect(rowLabelled(html, "Uncovered")).not.toContain(">credit</span>");
	});
});

function unmeasured(id: string, vendor: string): Plan {
	return {
		...uncoveredPlan,
		id: planId(id),
		vendor,
		label: id,
		publishedAllowance: null,
		families: [scored, unscored],
	};
}

describe("PlanRows' unmeasured plans", () => {
	it("lists the unmeasured plans by vendor, with the models each includes", () => {
		const html = planRows([
			unmeasured("alpha-one", "Alpha"),
			unmeasured("beta-one", "Beta"),
			unmeasured("alpha-two", "Alpha"),
		]);
		const section = html.slice(html.indexOf("Not yet measured"));
		expect(section.match(/<h3[^>]*>(Alpha|Beta)<\/h3>/g)).toHaveLength(2);
		expect(section.indexOf(">alpha-two<")).toBeLessThan(
			section.indexOf(">beta-one<"),
		);
		expect(section).toContain(`${familyName(scored)}, ${familyName(unscored)}`);
	});

	it("shows an unmeasured plan's limits in a disclosure, not only a tooltip", () => {
		const html = planRows([
			{
				...uncoveredPlan,
				label: "Unmeasured",
				limits: "5x higher usage limits",
				publishedAllowance: null,
			},
		]);
		expect(html).toMatch(
			/<details[^>]*><summary[^>]*>Limits<\/summary><p>5x higher usage limits<\/p><\/details>/,
		);
		expect(html).toContain('aria-label="Limits for Unmeasured"');
	});
});

/** Runs `check` with a sample that measures the plan's cap. */
function withSample(plan: Plan, check: () => void, family = scored) {
	samples.push({
		plan: plan.id,
		from: "2026-11-01T00:00:00Z",
		to: "2026-11-02T00:00:00Z",
		startUsedPercent: 0,
		endUsedPercent: 50,
		apiUsd: 100,
		apiUsdByFamily: { [family]: 100 },
		host: "test",
	});
	try {
		check();
	} finally {
		samples.pop();
	}
}

it("links the measured multiple to its promotion only at promotional usage", () => {
	const plan = {
		...uncoveredPlan,
		publishedAllowance: null,
		promotionByFamily: {
			[scored]: {
				summary: "Double usage",
				url: "https://example.com/promo",
				endsOn: "2027-01-03",
				usageFactor: 2,
			},
		},
	};
	withSample(plan, () => {
		const promoted = planRows([plan]);
		expect(promoted).toContain("weekly gauge observed");
		expect(promoted).toMatch(
			/href="https:\/\/example.com\/promo"[^>]+Double usage">2× promo/,
		);
		expect(planRows([{ ...plan, promotionByFamily: {} }])).not.toContain(
			"2× promo",
		);
	});
});

const doubled = {
	summary: "Double usage",
	url: "https://example.com/promo",
	endsOn: "2027-01-03",
	usageFactor: 2,
};

/** A measured plan doubling `scored` alone, out of the models it includes. */
const subsetPlan: Plan = {
	...uncoveredPlan,
	families: [scored, unscored],
	promotionByFamily: { [scored]: doubled },
};
const subsetLabel = `>${familyName(scored)} 2× promo<`;

it("names a limited promotion's models on the row it applies to", () => {
	const other = {
		...subsetPlan,
		id: planId("other"),
		label: "Other",
		promotionByFamily: {},
	};
	const html = planRows([subsetPlan, other]);
	expect(rowLabelled(html, "Uncovered")).toContain(subsetLabel);
	expect(rowLabelled(html, "Other")).not.toContain("2× promo");
});

it("names a limited promotion once when every plan shares it", () => {
	const other = { ...subsetPlan, id: planId("other"), label: "Other" };
	const html = planRows([subsetPlan, other]);
	expect(html.split(subsetLabel)).toHaveLength(2);
	expect(rowLabelled(html, "Uncovered")).not.toContain("2× promo");
	expect(rowLabelled(html, "Other")).not.toContain("2× promo");
});

it("labels each row when plans limit one promotion differently", () => {
	const wider: Plan = {
		...subsetPlan,
		id: planId("wider"),
		label: "Wider",
		promotionByFamily: { [scored]: doubled, [unscored]: doubled },
	};
	const html = planRows([subsetPlan, wider]);
	expect(rowLabelled(html, "Uncovered")).toContain(subsetLabel);
	expect(rowLabelled(html, "Wider")).toContain(">2× promo<");
	expect(html.match(/2× promo</g)).toHaveLength(2);
});

it("keeps the Astra boost link once ChatGPT Plus is measured", () => {
	const plus = plans.filter((plan) => plan.id === "chatgpt-plus");
	const [plan] = plus;
	const family = plan?.families[0];
	if (!plan || !family) throw new Error("chatgpt-plus lists no model");
	withSample(
		plan,
		() => {
			const html = planRows(plus);
			expect(html).toContain("weekly gauge observed");
			expect(html).toMatch(
				/href="https:\/\/help.openai.com[^>]+>GPT-6.3 Astra 3×/,
			);
		},
		family,
	);
});

it("returns no shared promotions or rows for an empty vendor group", () => {
	expect(vendorPromotions([])).toEqual({ shared: [], rows: [] });
});
