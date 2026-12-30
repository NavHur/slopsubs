// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { openList, spoken } from "./components/week/weekFixtures";
import { familyId } from "./domain/test-ids";
import { costEveryRun } from "./lib/costFixtures";
import { COVERED_FAMILIES, familyName } from "./lib/families";
import { requireValue } from "./lib/requireValue";
import { loadBothPages, openPage } from "./pageFixtures";

beforeAll(costEveryRun);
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

async function press(name: string) {
	await userEvent.click(screen.getByRole("button", { name }));
}

/** Presses a plan or a model in its list, opening the longer list of models for
 * one that a refresh has moved there. */
async function pick(list: "plans" | "models", name: string | RegExp) {
	const opened = within(openList(list));
	if (!opened.queryByRole("button", { name }))
		await userEvent.click(opened.getByText(/ more models$/));
	await userEvent.click(opened.getByRole("button", { name }));
	await userEvent.click(opened.getByRole("button", { name: "Done" }));
}

// Skipped once a refresh retires a model that these cases name.
const IDS = ["gpt-6-3-astra", "claude-opus-5-6", "gpt-6-luna", "gemini-4-neon"];
const HAS_MODELS = IDS.map(familyId).every((id) =>
	COVERED_FAMILIES.includes(id),
);

describe.skipIf(!HAS_MODELS)("the charts under the week", () => {
	it("draw the compared plans and the week's models", async () => {
		const fit = { among: ["gpt-6-3-astra"], amount: 50 };
		await openPage("/", fit, 'plans=["chatgpt-plus"]&families=auto');
		expect(sentence()).toContain("ChatGPT Plus and at API prices");
		expect(sentence()).toContain(`how ${ASTRA} scores`);
		await pick("plans", /^Claude Max /);
		await pick("models", OPUS);
		expect(sentence()).toContain("2 plans and at API prices");
		expect(sentence()).toContain("how 2 models score");
		await pick("plans", "Pay per token");
		expect(sentence()).not.toContain("API prices");
	});

	it("count what has a line, and say why the rest has none", async () => {
		const fit = { among: ["claude-opus-5-6"], amount: 50 };
		const picks = 'plans=["claude-max-5x","chatgpt-plus"]&families=auto';
		await openPage("/", fit, picks);
		await pick("models", NEON);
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
		await pick("plans", /^Claude Max /);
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
		await pick("models", LUNA);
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
