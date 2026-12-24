// @vitest-environment happy-dom
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, expect, it } from "vite-plus/test";
import { CHART_SECTIONS, parseViewSearch, SECTION_NAMES } from "#/lib/view";
import { ChartNav } from "./ChartNav";

// ScrollRow listens for font loads, which happy-dom does not have.
Object.defineProperty(document, "fonts", {
	configurable: true,
	value: new EventTarget(),
});

afterEach(cleanup);

const pin = "cost-vs-score.claude-max-20x.claude-fable-5-2-high";
const vs = "chatgpt-pro-200.gpt-6-2-sol-xhigh";

/** The chart nav alone, on a page opened at `search`. */
async function renderNav(search: string) {
	const rootRoute = createRootRoute();
	const page = createRoute({
		getParentRoute: () => rootRoute,
		path: "/",
		validateSearch: parseViewSearch,
		component: () => <ChartNav navRef={createRef()} />,
	});
	const router = createRouter({
		routeTree: rootRoute.addChildren([page]),
		history: createMemoryHistory({ initialEntries: [`/${search}`] }),
	});
	await router.load();
	render(<RouterProvider<typeof router> router={router} />);
	return within(screen.getByRole("navigation", { name: "Charts" }));
}

it("links every section with the page's pin and comparison", async () => {
	const nav = await renderNav(`?pin=${pin}&vs=${vs}&chart=cost-vs-score`);
	const hrefParams = CHART_SECTIONS.map((id) => {
		const link = nav.getByRole("link", { name: SECTION_NAMES[id] });
		const href = new URL(link.getAttribute("href") ?? "", "https://x.test");
		return {
			pin: href.searchParams.get("pin"),
			vs: href.searchParams.get("vs"),
			chart: href.searchParams.get("chart"),
		};
	});
	expect(hrefParams).toEqual(
		CHART_SECTIONS.map((chart) => ({ pin, vs, chart })),
	);
});
