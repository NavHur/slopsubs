// @vitest-environment happy-dom
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { leaderboards } from "#/data";
import { PINNABLE_CHARTS } from "#/lib/pinnable-charts";
import { CHART_NAMES, type PinnableChart, parseViewSearch } from "#/lib/view";
import { ChartTabs } from "./ChartTabs";

afterEach(cleanup);

const [first, second] = leaderboards.intelligence.models;
const pin = `cost-vs-score.claude-max-20x.${first.id}`;
const vs = `chatgpt-pro-200.${second.id}`;

/** The chart tabs alone, Cost vs score open, on a page opened at `search`. */
async function renderTabs(search: string) {
	const onOpen = vi.fn<(chart: PinnableChart) => void>();
	const rootRoute = createRootRoute();
	const page = createRoute({
		getParentRoute: () => rootRoute,
		path: "/",
		validateSearch: parseViewSearch,
		component: () => <ChartTabs open="cost-vs-score" onOpen={onOpen} />,
	});
	const router = createRouter({
		routeTree: rootRoute.addChildren([page]),
		history: createMemoryHistory({ initialEntries: [`/${search}`] }),
	});
	await router.load();
	render(<RouterProvider<typeof router> router={router} />);
	const nav = within(screen.getByRole("navigation", { name: "Charts" }));
	return { nav, onOpen, router };
}

it("links every chart with the page's pin and comparison", async () => {
	const { nav } = await renderTabs(`?pin=${pin}&vs=${vs}`);
	const linked = PINNABLE_CHARTS.map((chart) => {
		const link = nav.getByRole("link", { name: CHART_NAMES[chart] });
		const href = new URL(link.getAttribute("href") ?? "", "https://x.test");
		return {
			pin: href.searchParams.get("pin"),
			vs: href.searchParams.get("vs"),
			chart: href.searchParams.get("chart"),
		};
	});
	expect(linked).toEqual(PINNABLE_CHARTS.map((chart) => ({ pin, vs, chart })));
});

it("marks the open chart alone as the current one", async () => {
	const { nav } = await renderTabs("");
	const current = nav.getAllByRole("link", { current: true });
	expect(current.map((link) => link.textContent)).toEqual([
		CHART_NAMES["cost-vs-score"],
	]);
});

it("opens a chart in place on a plain press, and leaves the others to the browser", async () => {
	const { nav, onOpen, router } = await renderTabs("");
	const tab = nav.getByRole("link", { name: CHART_NAMES.tradeoffs });
	const user = userEvent.setup();
	await user.keyboard("{Control>}");
	await user.click(tab);
	await user.keyboard("{/Control}");
	expect(onOpen).not.toHaveBeenCalled();
	await user.click(tab);
	expect(onOpen).toHaveBeenCalledExactlyOnceWith("tradeoffs");
	// The page opens it, so its link must not navigate too.
	expect(router.state.location.search.chart).toBeUndefined();
});
