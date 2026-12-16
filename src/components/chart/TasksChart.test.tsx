// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { OUR_GAUGE_READINGS } from "#/domain/enums";
import type { BenchmarkPoint, FamilyId, Plan, PlanId } from "#/domain/model";
import { tasksPerWeek } from "#/domain/ranges";
import { valueLines } from "#/domain/value";
import { familyColor } from "#/lib/families";
import { TasksChart } from "./TasksChart";

const opus = "claude-opus-5-5" as FamilyId;
const capBasis = "Half Theo's Ultra figure (Max is 5x Pro weekly, Ultra 10x)";

const plan: Plan = {
	id: "claude-max-5x" as PlanId,
	vendor: "Claude Code",
	lab: "anthropic",
	label: "Claude Max",
	monthlyPriceUsd: 100,
	harnesses: ["Claude Code"],
	families: [opus],
	limits: "weekly cap",
	includedApiCreditUsd: 0,
	allowanceKind: "rate-window",
	thirdPartyHarnessAllowed: false,
	confidence: "primary",
	sourceUrl: "https://example.com/pricing",
	reportedCap: {
		weeklyCapApiUsdByFamily: { [opus]: 50 },
		by: "Theo",
		url: "https://example.com/video",
		basis: capBasis,
	},
	publishedAllowance: null,
	weeklyShareByFamily: {},
	maxEffortByFamily: {},
	promotionByFamily: {},
};

const benchmark: BenchmarkPoint = {
	id: "opus-low",
	family: opus,
	name: "Opus",
	lab: "anthropic",
	labName: "Anthropic",
	deprecated: false,
	effort: "low",
	effortLabel: "low",
	effortOrder: 2,
	score: 40,
	costPerTaskUsd: 2,
	tokensPerTask: 1000,
	secondsPerTask: null,
	inputPricePerMTokUsd: 5,
	outputPricePerMTokUsd: 25,
};

function markup(onPlan = plan, benchmarks = [benchmark]) {
	const lines = valueLines({
		benchmarks,
		families: onPlan.families,
		plans: [onPlan],
		samples: [],
		showApi: false,
		hiddenEfforts: [],
	});
	return renderToStaticMarkup(<TasksChart plans={tasksPerWeek(lines)} />);
}

describe("TasksChart", () => {
	it("shows where a plan's cap comes from as visible text", () => {
		const text = `${capBasis}. Not measured by us yet.`;
		const elementText = markup().replaceAll("&#x27;", "'");
		expect(elementText).toContain(`>${text}</`);
	});

	it("says a cap read off our own gauge was read by us, not that it is unmeasured", () => {
		const ours: Plan = {
			...plan,
			reportedCap: { ...plan.reportedCap!, by: OUR_GAUGE_READINGS },
		};
		const html = markup(ours).replaceAll("&#x27;", "'");
		expect(html).toContain(
			`>${capBasis}. Read off our gauge by hand, not yet from usage samples.</`,
		);
		expect(html).not.toContain("Not measured by us yet.");
	});

	it("heads a plan with its fullest cap and says why a model's quota is smaller", () => {
		const fable = "claude-fable-5-2" as FamilyId;
		const withFable: Plan = {
			...plan,
			families: [opus, fable],
			reportedCap: {
				...plan.reportedCap!,
				weeklyCapApiUsdByFamily: { [fable]: 20, [opus]: 50 },
			},
			weeklyShareByFamily: { [fable]: 0.5 },
		};
		const html = markup(withFable, [
			benchmark,
			{ ...benchmark, id: "fable-low", family: fable, name: "Fable" },
		]);
		expect(html).toContain("$50 a week at API prices");
		expect(html).toContain("· half the weekly cap<");
		expect(html).toContain(
			"Not measured by us yet. Fable 5.2 fills it 2.5× faster than Opus 5.5.",
		);
	});

	it("half fills the dots of a plan whose cap is estimated, not hollow like API prices", () => {
		const document = new DOMParser().parseFromString(markup(), "text/html");
		const dots = document.querySelectorAll('g[role="button"]');
		expect(dots.length).toBeGreaterThan(0);
		for (const dot of dots) {
			const half = dot.querySelector("path");
			const outline = dot.querySelector("circle[stroke]");
			const x = Number(outline?.getAttribute("cx"));
			const y = Number(outline?.getAttribute("cy"));
			const r = Number(outline?.getAttribute("r"));
			expect(r).toBeGreaterThan(0);
			expect(half?.getAttribute("d")).toBe(
				`M${x} ${y - r}A${r} ${r} 0 0 0 ${x} ${y + r}Z`,
			);
			expect(half?.getAttribute("fill")).toBe(familyColor(opus));
			const filled = Array.from(dot.querySelectorAll("circle"), (c) =>
				c.getAttribute("fill"),
			);
			expect(filled).not.toContain(familyColor(opus));
		}
	});

	it("names each model in the text colour, its brand on an SVG dot the PNG export draws", () => {
		const html = markup();
		const brand = familyColor(opus);
		expect(html).not.toContain(`style="color:${brand}`);
		const dot = html.match(
			/<svg aria-hidden="true"[^>]*><circle[^>]*fill="([^"]*)"/,
		);
		expect(dot?.[1]).toBe(brand);
	});
});
