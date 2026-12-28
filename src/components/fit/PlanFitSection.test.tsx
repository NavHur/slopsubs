import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { samples } from "#/data";
import { planValue } from "#/domain/value";
import type { FitSearch } from "#/lib/fit";
import type { QuestionScreen } from "#/lib/fitQuiz";
import { parseViewSearch } from "#/lib/view";
import { fixturePlans, TEST_PROMO } from "../promoFixture";
import { PlanFitSection } from "./PlanFitSection";
import { QuizQuestion } from "./QuizQuestion";
import type { ChartsAction } from "./QuizResult";

/** Charts with nothing checked; these tests leave them alone. */
const NO_CHARTS: ChartsAction = {
	shown: { plans: [], families: [], api: true, hiddenReasoning: [] },
	onShow: vi.fn<() => void>(),
};

/** The section's text for a `fit` param, parsed the way the page parses it. */
function text(fit?: FitSearch, promos = false): string {
	const parsed = parseViewSearch(fit === undefined ? {} : { fit }).fit;
	const html = renderToStaticMarkup(
		<PlanFitSection
			benchmark="intelligence"
			promos={promos}
			plans={fixturePlans(promos).map((plan) => planValue(plan, samples))}
			fit={parsed satisfies FitSearch | undefined}
			onChange={vi.fn<() => void>()}
			charts={NO_CHARTS}
		/>,
	);
	return html
		.replace(/<[^>]+>/g, " ")
		.replaceAll("&#x27;", "'")
		.replace(/\s+/g, " ");
}

/** A question on screen, as the section would hand it to QuizQuestion. */
function screen(
	index: number,
	draft: FitSearch,
	invalid: QuestionScreen["invalid"] = [],
): QuestionScreen {
	return { kind: "question", index, draft, invalid };
}

function questionHtml(
	question: QuestionScreen,
	backLabel: string | null = "Back",
): string {
	return renderToStaticMarkup(
		<QuizQuestion
			screen={question}
			benchmarkName="Intelligence Index"
			backLabel={backLabel}
			onAnswer={vi.fn<() => void>()}
			onEntry={vi.fn<() => void>()}
			onBack={vi.fn<() => void>()}
			onNext={vi.fn<() => void>()}
		/>,
	);
}

describe("PlanFitSection", () => {
	it("counts and explains promoted usage in the quiz", () => {
		expect(text({}, true)).toContain("Claude Pro fits with 63% headroom.");
		expect(text({}, true)).toContain(TEST_PROMO.summary);
		expect(text({})).not.toContain(TEST_PROMO.summary);
	});
	it("opens on the quiz's first question when no answers are in the URL", () => {
		expect(text()).toContain("1 of 3 Which models do you use?");
		expect(text()).not.toContain("fits with");
	});

	it("opens a finished quiz's link on its result, with the answers above it", () => {
		// $250 a week of Opus against Pro's $342 weekly cap.
		const result = text({});
		expect(result).toContain(
			"Opus 5.6 · $250 of API usage a week · no budget Change answers",
		);
		expect(result).toContain("Claude Pro fits with 27% headroom.");
	});

	it("refers visitors who finish to LiteQuiz", () => {
		expect(text({})).toContain("Like this quiz? Build your own with LiteQuiz");
		expect(text()).not.toContain("LiteQuiz");
	});
});

describe("PlanFitSection's ranking", () => {
	it("says when paying per token is cheaper", () => {
		expect(text({ amount: 1 })).toContain("Paying per token is cheaper");
	});

	it("respects Fable's half share on Claude Max", () => {
		const fable = text({ models: ["claude-fable-5-2"], amount: 500 });
		expect(fable).toContain("Claude Ultra fits with");
		expect(fable).toMatch(/Too small for this week Claude Max .* covered/);
		expect(fable).toContain("Doesn't include Fable 5.2: Claude Pro,");
	});

	it("sets aside a vendor's several plans under the vendor's name", () => {
		const opus = text({ amount: 250 });
		expect(opus).toContain("Codex (4 plans)");
		expect(opus).not.toContain("ChatGPT Pro 200");
	});

	it("says when no single plan covers the week", () => {
		expect(text({ amount: 5000 })).toContain(
			"No single plan covers this week. Claude Ultra comes closest",
		);
	});

	it("hides plans over the budget", () => {
		const capped = text({ amount: 500, budget: 50 });
		expect(capped).toContain("Over your budget:");
		expect(capped).not.toContain("Claude Max fits");
	});
});

describe("PlanFitSection's shortfall", () => {
	it("says how far short the closest plan falls", () => {
		expect(text({ amount: 5000 })).toMatch(
			/comes closest, at \d+% of it and \$[\d,]+ a month short\./,
		);
	});
});

describe("QuizQuestion", () => {
	it("shows the split it counts when the shares don't add up to 100%", () => {
		const html = questionHtml(
			screen(0, {
				models: ["claude-opus-5-6", "claude-fable-5-2"],
				weights: { "claude-fable-5-2": 150 },
			}),
			null,
		);
		expect(html).toContain("Counted as Opus 5.6 25%, Fable 5.2 75%.");
	});

	it("never counts a partial share as 100%", () => {
		const html = questionHtml(
			screen(0, {
				models: ["claude-opus-5-6", "claude-fable-5-2"],
				weights: { "claude-opus-5-6": 199, "claude-fable-5-2": 1 },
			}),
		);
		expect(html).toContain("Counted as Opus 5.6 &gt;99%, Fable 5.2 1%.");
	});

	it("tells a visitor why a field with no answer won't move on", () => {
		const usage = questionHtml(screen(1, {}, ["amount"]));
		expect(usage).toContain('aria-invalid="true"');
		expect(usage).toContain("Enter an amount above 0.");
		const budget = questionHtml(screen(2, {}, ["budget"]));
		expect(budget).toContain("A budget must be above $0.");
		expect(questionHtml(screen(2, {}))).not.toContain('aria-invalid="true"');
	});

	it("offers every effort for weekly tasks, Minimal included", () => {
		const usage = questionHtml(screen(1, { unit: "tasks" }));
		expect(usage).toContain(">Low</button>");
		expect(usage).toContain(">Minimal</button>");
	});

	it("wraps the effort choices at phone width, and no other control", () => {
		const usage = questionHtml(screen(1, { unit: "tasks" }));
		function fieldset(name: string) {
			return usage.match(
				new RegExp(`<fieldset aria-label="${name}"[^>]*>`),
			)?.[0];
		}
		expect(fieldset("Reasoning effort")).toContain("flex-wrap");
		expect(fieldset("Usage unit")).not.toContain("flex-wrap");
	});
});
