// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, it } from "vite-plus/test";
import { loadBothPages, openPage } from "./pageFixtures";

beforeAll(loadBothPages);
afterEach(cleanup);

it("puts the week's cheapest plans in the charts, then jumps to them", async () => {
	// Four plans fit, so the button caps its pick at three.
	const fit = { models: ["gpt-6-3-astra"], amount: 50 };
	const user = userEvent.setup();
	const router = await openPage("/", fit, "api=false");
	await user.click(
		screen.getByRole("button", {
			name: "Chart the 3 cheapest that hold the week",
		}),
	);
	await waitFor(() =>
		expect(router.state.location.search).toMatchObject({
			plans: ["chatgpt-plus", "chatgpt-pro-100", "chatgpt-pro-200"],
			families: ["gpt-6-3-astra"],
			api: true,
			fit,
			chart: "cost-vs-score",
		}),
	);
	expect(document.activeElement).toBe(
		screen.getByRole("heading", { name: "Cost vs score" }),
	);
});

it("draws the plans it puts in the charts, whatever models those showed", async () => {
	const user = userEvent.setup();
	await openPage(
		"/",
		{ any: true, amount: 250 },
		"families=[]&chart=cost-vs-score",
	);
	expect(screen.queryByRole("group", { name: "Points" })).toBeNull();
	await user.click(screen.getByRole("button", { name: /^Chart the /u }));
	expect(await screen.findByRole("group", { name: "Points" })).toBeTruthy();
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
