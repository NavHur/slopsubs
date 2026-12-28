// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { spoken } from "./components/week/weekFixtures";
import { leaderboards } from "./data";
import { hasCost } from "./domain/cost";
import { familyId } from "./domain/test-ids";
import { COVERED_FAMILIES, familyName } from "./lib/families";
import { requireValue } from "./lib/requireValue";
import { loadBothPages, openPage } from "./pageFixtures";

beforeAll(loadBothPages);
afterEach(cleanup);

const ASTRA = familyName(familyId("gpt-6-3-astra"));
const OPUS = familyName(familyId("claude-opus-5-6"));
const LUNA = familyName(familyId("gpt-6-luna"));
const NEON = familyName(familyId("gemini-4-neon"));

/** What the open chart draws, as its own sentence has it. */
function sentence(): string {
	const charts = screen.getByRole("region", { name: "Charts" });
	const said = [...charts.querySelectorAll("p")].map(spoken);
	return requireValue(
		said.find((line) => line.startsWith("What one ")),
		"the chart's sentence",
	);
}

function press(name: string | RegExp) {
	return userEvent.click(screen.getByRole("button", { name }));
}

// Skipped once a refresh retires a model that these cases name, or leaves it
// without a cost on the benchmark that the charts open with.
const IDS = ["gpt-6-3-astra", "claude-opus-5-6", "gpt-6-luna", "gemini-4-neon"];
const COSTED = new Set(
	leaderboards.intelligence.models.filter(hasCost).map((row) => row.family),
);
const HAS_MODELS = IDS.map(familyId).every(
	(id) => COVERED_FAMILIES.includes(id) && COSTED.has(id),
);

describe.skipIf(!HAS_MODELS)("the charts under the week", () => {
	it("draw the compared plans and the week's models", async () => {
		const fit = { among: ["gpt-6-3-astra"], amount: 50 };
		await openPage("/", fit, 'plans=["chatgpt-plus"]&families=auto');
		expect(sentence()).toContain("ChatGPT Plus and at API prices");
		expect(sentence()).toContain(`how ${ASTRA} scores`);
		await press(/^Claude Max /);
		await press(OPUS);
		expect(sentence()).toContain("2 plans and at API prices");
		expect(sentence()).toContain("how 2 models score");
		await press("Pay per token");
		expect(sentence()).not.toContain("API prices");
	});

	it("count what has a line, and say why the rest has none", async () => {
		const fit = { among: ["claude-opus-5-6"], amount: 50 };
		const picks = 'plans=["claude-max-5x","chatgpt-plus"]&families=auto';
		await openPage("/", fit, picks);
		await press(NEON);
		expect(sentence()).toContain("on Claude Max and at API prices");
		expect(sentence()).toContain(`how ${OPUS} scores`);
		for (const line of [
			"Can't run any picked model: ChatGPT Plus.",
			`Not in the picked plans: ${NEON}.`,
		])
			expect(screen.getByText(line)).toBeTruthy();
	});

	it("claim no plans or models while nothing has a line", async () => {
		const fit = { among: ["claude-opus-5-6"], amount: 50 };
		await openPage("/", fit, 'plans=["chatgpt-plus"]&families=auto');
		expect(sentence()).toContain("task costs, against how a model scores.");
		await press(/^Claude Max /);
		expect(sentence()).toContain(`how ${OPUS} scores.`);
	});
});

describe.skipIf(!HAS_MODELS)("the charts on a link of other models", () => {
	const OTHERS =
		'plans=["claude-max-5x","chatgpt-plus"]&families=["claude-opus-5-6"]';
	const NOTE = "The link you opened draws other models than your week's.";

	it("draw what an older link names, until told to follow the week", async () => {
		const fit = { models: ["gpt-6-3-astra"], amount: 50 };
		await openPage("/", fit, OTHERS);
		expect(sentence()).toContain(`how ${OPUS} scores`);
		expect(screen.getByText(NOTE)).toBeTruthy();
		await press("Draw your week's models");
		expect(sentence()).toContain(`how ${ASTRA} scores`);
		expect(screen.queryByText(NOTE)).toBeNull();
		expect(document.activeElement?.tagName).toBe("SELECT");
	});

	it("follow the week once the visitor picks a model for it", async () => {
		const fit = { models: ["gpt-6-3-astra"], amount: 50 };
		const router = await openPage("/", fit, OTHERS);
		await press(LUNA);
		await waitFor(() =>
			expect(router.state.location.search.fit?.among).toHaveLength(2),
		);
		const { families, fit: week } = router.state.location.search;
		expect(families).toBe("auto");
		expect(week?.amount).toBe(50);
		expect(sentence()).toContain("how 2 models score");
	});
});

it("says once why the 3D chart draws nothing, and not how to turn it", async () => {
	const untimed = "chart=tradeoffs&benchmark=frontiercode";
	await openPage("/", { any: true, amount: 250 }, untimed);
	expect(screen.getAllByText(/time per task/)).toHaveLength(1);
	expect(screen.queryByText(/to turn it/)).toBeNull();
});

it("counts a week of tasks again when the charts change the benchmark", async () => {
	const fit = { any: true, unit: "tasks", amount: 100 } as const;
	const router = await openPage("/", fit, "chart=cost-vs-score");
	const benchmark = screen.getByRole("combobox", {
		name: "Benchmark that defines a task",
	});
	fireEvent.change(benchmark, { target: { value: "omniscience" } });
	await waitFor(() =>
		expect(router.state.location.search.benchmark).toBe("omniscience"),
	);
	expect(router.state.location.search.fit).toMatchObject({ unit: "tasks" });
	expect(router.state.location.search.fit?.amount).not.toBe(100);
});
