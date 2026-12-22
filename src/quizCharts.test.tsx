// @vitest-environment happy-dom
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { getRouter } from "./router";

vi.mock("./routes/__root", async () => {
	const { createRootRoute } = await import("@tanstack/react-router");
	return { Route: createRootRoute() };
});

afterEach(cleanup);

it("writes the quiz pick before jumping to Cost vs score", async () => {
	Object.defineProperty(document, "fonts", {
		value: new EventTarget(),
		configurable: true,
	});
	// Four plans fit, so the button caps its pick at three.
	const fit = { models: ["gpt-6-3-astra"], amount: 50 };
	const user = userEvent.setup();
	const router = getRouter();
	router.update({
		history: createMemoryHistory({
			initialEntries: [
				`/?api=false&fit=${encodeURIComponent(JSON.stringify(fit))}`,
			],
		}),
	});
	// Loaded first, so render() mounts the whole page before it returns. A
	// findBy would instead race that mount against its one-second timeout.
	await router.load();
	render(<RouterProvider router={router} />);
	await user.click(
		screen.getByRole("button", {
			name: /Show the 3 cheapest in the charts/,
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
		document.querySelector("#cost-vs-score h2"),
	);
});
