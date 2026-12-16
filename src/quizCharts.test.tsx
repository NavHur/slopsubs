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
	const user = userEvent.setup();
	const router = getRouter();
	router.update({
		history: createMemoryHistory({
			initialEntries: ["/?api=false&fit=%7B%22amount%22%3A250%7D"],
		}),
	});
	render(<RouterProvider router={router} />);
	await user.click(
		await screen.findByRole("button", {
			name: /Show the 3 cheapest in the charts/,
		}),
	);
	await waitFor(() =>
		expect(router.state.location.search).toMatchObject({
			plans: ["claude-pro", "google-ai-ultra-5x", "claude-max-5x"],
			families: ["claude-opus-5-5"],
			api: true,
			fit: { amount: 250 },
			chart: "cost-vs-score",
		}),
	);
	expect(document.activeElement).toBe(
		document.querySelector("#cost-vs-score h2"),
	);
});
