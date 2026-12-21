import { describe, expect, it } from "vite-plus/test";
import type {
	DataChanges,
	ScoreChange,
	ValueChange,
} from "../src/domain/data-changes.ts";
import type { FamilyId, PlanId } from "../src/domain/model.ts";
import { printedScore } from "../src/domain/rounding.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import type { EndingSoon } from "./offer-expiry.ts";

const astra = "gpt-6-astra" as FamilyId;

const none: DataChanges = {
	familiesAdded: [],
	familiesRemoved: [],
	scores: [],
	prices: [],
	planValues: [],
	changedFiles: [],
	refetchedFiles: [],
};

const point = {
	benchmark: "intelligence",
	family: astra,
	name: "GPT-6 Astra",
	effortLabel: "High",
} as const;

const scoreChange: ScoreChange = {
	...point,
	kind: "moved",
	before: printedScore(70),
	after: printedScore(72.5),
};

const valueChange: ValueChange = {
	planId: "chatgpt-pro-200" as PlanId,
	label: "Pro",
	family: astra,
	name: "GPT-6 Astra",
	before: 21,
	after: 25,
};

const VALUE_NUMBERS = /: (\S+) → (\S+) API value per dollar/;
const INPUT_PRICES = /: (\S+) \/ \S+ → (\S+) \/ \S+ per MTok/;
const OUTPUT_PRICES = /: \S+ \/ (\S+) → \S+ \/ (\S+) per MTok/;

/** The printed before and after numbers a pattern captures from the body. */
function movesOf(body: string, pattern: RegExp): [string, string] {
	const match = pattern.exec(body);
	if (!match) throw new Error(`No line matches ${pattern} in:\n${body}`);
	return [match[1], match[2]];
}

const BRIEFCASE_HEADING = "### AA Briefcase moves over 3 Elo, taken from AA";

function sectionLines(body: string, heading: string): string[] {
	const lines = body.split("\n");
	const start = lines.indexOf(heading);
	if (start < 0) return [];
	return lines.slice(start + 2, lines.indexOf("", start + 2));
}

describe("renderDataChanges", () => {
	it("shows every kind of change", () => {
		const body = renderDataChanges(
			{
				familiesAdded: [
					{ family: "muse-spark-1-4" as FamilyId, name: "Muse Spark 1.4" },
				],
				familiesRemoved: [
					{ family: "old-model" as FamilyId, name: "Old Model" },
				],
				scores: [scoreChange],
				prices: [
					{
						family: astra,
						name: "GPT-6 Astra",
						before: { input: 2, output: 10 },
						after: { input: 1.5, output: 10 },
					},
				],
				planValues: [valueChange],
				changedFiles: ["benchmarks.json", "plans.json"],
				refetchedFiles: ["frontiercode.json"],
			},
			[],
		);
		for (const text of [
			"Muse Spark 1.4",
			"Old Model",
			"70.0 → 72.5",
			"$2 / $10 → $1.5 / $10",
			"21× → 25×",
			"GPT-6 Astra (`gpt-6-astra`)",
			"`plans.json`",
			"`frontiercode.json`",
		])
			expect(body).toContain(text);
	});

	describe("an AA Briefcase move over 3 Elo", () => {
		const briefcase = (before: number, after: number): ScoreChange => ({
			...point,
			benchmark: "aa-briefcase",
			kind: "moved",
			before: printedScore(before),
			after: printedScore(after),
		});

		it("is listed with its model, effort, old and new rating and gap", () => {
			const body = renderDataChanges(
				{
					...none,
					scores: [
						briefcase(1670.7, 1664.2),
						{ ...briefcase(1600, 1603.1), effortLabel: "Medium" },
						{ ...briefcase(1797, 1796.9), effortLabel: "Low" },
					],
					changedFiles: ["aa-evals.json", "chart-benchmarks.json"],
				},
				[],
			);
			expect(sectionLines(body, BRIEFCASE_HEADING)).toEqual([
				"- GPT-6 Astra (High): 1670.7 → 1664.2 (−6.5)",
				"- GPT-6 Astra (Medium): 1600.0 → 1603.1 (+3.1)",
			]);
			expect(sectionLines(body, "### Scores")).toEqual([
				"- AA Briefcase: GPT-6 Astra (High) 1670.7 → 1664.2 (−6.5)",
				"- AA Briefcase: GPT-6 Astra (Medium) 1600.0 → 1603.1 (+3.1)",
				"- AA Briefcase: GPT-6 Astra (Low) 1797.0 → 1796.9 (−0.1)",
			]);
		});

		it("lists all 41 moves in both score sections", () => {
			const scores = Array.from({ length: 41 }, (_, i) => ({
				...briefcase(1600, 1604),
				family: `model-${i}` as FamilyId,
				name: `Model ${i + 1}`,
			}));
			const body = renderDataChanges({ ...none, scores }, []);
			expect(sectionLines(body, BRIEFCASE_HEADING)).toEqual(
				scores.map(({ name }) => `- ${name} (High): 1600.0 → 1604.0 (+4.0)`),
			);
			expect(sectionLines(body, "### Scores")).toEqual(
				scores.map(
					({ name }) => `- AA Briefcase: ${name} (High) 1600.0 → 1604.0 (+4.0)`,
				),
			);
		});

		it("leaves out a move of exactly 3 and other evals' moves", () => {
			const body = renderDataChanges(
				{
					...none,
					scores: [
						briefcase(1600, 1603),
						{ ...briefcase(40, 50), benchmark: "terminalbench-4-1" },
					],
				},
				[],
			);
			expect(sectionLines(body, BRIEFCASE_HEADING)).toEqual([]);
		});
	});

	it.each([
		[21, 21.4],
		[0.01, 0.01002],
	])("tells a plan value of %d and %d apart", (before, after) => {
		const body = renderDataChanges(
			{
				...none,
				planValues: [{ ...valueChange, before, after }],
			},
			[],
		);
		const [was, now] = movesOf(body, VALUE_NUMBERS);
		expect(was).not.toBe(now);
	});

	it.each([
		["input", INPUT_PRICES, 0.141, 0.144],
		["input", INPUT_PRICES, 2, 2.004],
		["input", INPUT_PRICES, 1.23456781, 1.23456782],
		["output", OUTPUT_PRICES, 100.1, 100.4],
	])(
		"tells a list price %s that rounds the same apart",
		(side, pattern, was, now) => {
			const body = renderDataChanges(
				{
					...none,
					prices: [
						{
							family: astra,
							name: "GPT-6 Astra",
							before: { input: 5, output: 5, [side]: was },
							after: { input: 5, output: 5, [side]: now },
						},
					],
				},
				[],
			);
			const [before, after] = movesOf(body, pattern);
			expect(before).not.toBe(after);
		},
	);

	it.each([
		[
			{
				...point,
				benchmark: "aa-briefcase",
				kind: "moved",
				before: printedScore(1797),
				after: printedScore(1796.9),
			},
			"- AA Briefcase: GPT-6 Astra (High) 1797.0 → 1796.9 (−0.1)",
		],
		[
			{
				...point,
				benchmark: "frontiercode",
				kind: "moved",
				before: printedScore(31.6),
				after: printedScore(31.8),
			},
			"- FrontierCode 2.0: GPT-6 Astra (High) 31.6% → 31.8% (+0.2)",
		],
	] satisfies [ScoreChange, string][])(
		"prints a score move as the gap between its printed scores",
		(change, line) => {
			const body = renderDataChanges({ ...none, scores: [change] }, []);
			expect(body.split("\n")).toContain(line);
		},
	);

	it("shows a score point that appeared or lost its score", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [
					{
						...point,
						effortLabel: "Low",
						kind: "new",
						after: printedScore(72.5),
					},
					{
						...point,
						effortLabel: "Max",
						kind: "unscored",
						before: printedScore(70),
					},
				],
			},
			[],
		);
		expect(body).toContain("(Low) new");
		expect(body).toContain("(Max) 70.0, no longer scored");
	});

	it("ends a refetch-only body with a line starting 'No data changed.'", () => {
		const body = renderDataChanges(
			{
				...none,
				refetchedFiles: ["benchmarks.json", "chart-benchmarks.json"],
			},
			[],
		);
		const lastLine = body.split("\n").at(-1) ?? "";
		expect(lastLine.startsWith("No data changed.")).toBe(true);
	});

	it("does not start the last line 'No data changed.' when files changed", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [scoreChange],
				changedFiles: ["chart-benchmarks.json"],
				refetchedFiles: ["benchmarks.json"],
			},
			[],
		);
		const lastLine = body.split("\n").at(-1) ?? "";
		expect(lastLine.startsWith("No data changed.")).toBe(false);
	});

	it("leads with the offers ending soon, naming the file to edit", () => {
		const body = renderDataChanges({ ...none, planValues: [valueChange] }, [
			{
				kind: "offer",
				planId: "google-ai-pro-annual" as PlanId,
				endsOn: "2026-12-01",
				daysLeft: 0,
			},
			{
				kind: "promo",
				planId: "opencode-go" as PlanId,
				family: "gemini-4-argon",
				endsOn: "2026-12-04",
				daysLeft: 3,
			},
		]);
		expect(body.split("\n").slice(0, 4)).toEqual([
			"### Offers ending soon",
			"",
			"- google-ai-pro-annual: the offer ends on 2026-12-01 (today), and build-plans refuses it the day after. Remove its row from research/plans/\\<vendor>.json and its PLAN_FAMILIES entry in scripts/plan-families.ts (docs/agents/data-refresh.md, “Offers ending soon”).",
			"- opencode-go: the gemini-4-argon promotion ends on 2026-12-04 (in 3 days), and build-plans refuses it the day after. Confirm the promotion ends and the family's new rates or allowance, update those if needed, and remove the ended promotion from the plan's promos in scripts/go-pricing.ts or scripts/credit-vendors.ts, or the plan's usagePromotion in scripts/plan-families.ts (docs/agents/data-refresh.md, “Offers ending soon”).",
		]);
		expect(body).toContain("### Plan value multiples");
	});

	it("lists every expiry warning even when there are more than 40", () => {
		const offers = Array.from(
			{ length: 42 },
			(_, index): Extract<EndingSoon, { kind: "promo" }> => ({
				kind: "promo",
				planId: "opencode-go" as PlanId,
				family: `family-${index}`,
				endsOn: "2026-12-01",
				daysLeft: 0,
			}),
		);
		const body = renderDataChanges(none, offers);
		for (const offer of offers)
			expect(body).toContain(
				`- ${offer.planId}: the ${offer.family} promotion ends on 2026-12-01`,
			);
		expect(body).not.toContain("…and");
	});

	it("leaves the body as it was when nothing ends soon", () => {
		const changes = { ...none, planValues: [valueChange] };
		const body = renderDataChanges(changes, []);
		expect(body).not.toContain("Offers ending soon");
		expect(body.startsWith("### Plan value multiples")).toBe(true);
	});
});
