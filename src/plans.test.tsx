// @vitest-environment happy-dom
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import {
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { leaderboards } from "./data";
import { hasCost } from "./domain/cost";
import { COVERED_FAMILIES } from "./lib/families";
import type { FitSearch } from "./lib/fit";
import { requireValue } from "./lib/requireValue";
import { DEFAULT_VIEW } from "./lib/view";
import { getRouter } from "./router";

afterEach(cleanup);

/** One of the site's pages, opened with this week and these params. */
async function open(page: string, fit: FitSearch, params = "") {
	const query = `${params}&fit=${encodeURIComponent(JSON.stringify(fit))}`;
	const router = getRouter();
	router.update({
		history: createMemoryHistory({ initialEntries: [`${page}?${query}`] }),
	});
	// Loaded first, so render() mounts the whole page before it returns.
	await router.load();
	render(<RouterProvider router={router} />);
	return router;
}

function title(): string {
	return screen.getByRole("heading", { level: 1 }).textContent;
}

/** The names on the rows whose box is marked under a size of week. */
function markedUnder(size: string): string[] {
	const table = within(screen.getByRole("table"));
	const heads = table.getAllByRole("columnheader");
	const column = heads.findIndex((head) => head.textContent.includes(size));
	return table
		.getAllByRole("row")
		.flatMap((row) => {
			const cell = row.children.item(column);
			const marked = cell?.textContent.includes(
				"the cheapest box that holds it",
			);
			return marked ? [requireValue(row.children.item(0), "a row's head")] : [];
		})
		.map((head) => head.textContent);
}

/** Follows a link, and waits for the page whose title has these words. */
async function follow(link: string, words: string): Promise<void> {
	await userEvent.click(screen.getByRole("link", { name: link }));
	await waitFor(() => expect(title()).toContain(words));
}

describe("the page with every plan", () => {
	it("marks the plan that the front page answers the same week with", async () => {
		const fit = { any: true, amount: 640 };
		await open("/", fit);
		const plan = title().replace(" holds your week", "");
		cleanup();
		await open("/plans", fit);
		const [marked, ...others] = markedUnder("your week");
		expect(marked).toContain(plan);
		expect(others).toEqual([]);
	});

	it("follows the week as it changes, and keeps it in the link", async () => {
		const router = await open("/plans", { any: true, amount: 250 });
		const amount = screen.getByRole("spinbutton", { name: "Dollars a week" });
		await userEvent.clear(amount);
		await userEvent.type(amount, "640");
		expect(
			screen.getByRole("columnheader", { name: /^\$640 of work a week/ }),
		).toBeTruthy();
		await waitFor(() =>
			expect(router.state.location.search.fit).toEqual({
				any: true,
				amount: 640,
			}),
		);
		expect(router.state.location.pathname).toBe("/plans");
	});
});

/** The models that this benchmark ran at one effort only, which has no name. */
const loneEffort = COVERED_FAMILIES.filter((family) => {
	const { models } = leaderboards[DEFAULT_VIEW.benchmark];
	const own = models.filter((p) => p.family === family && hasCost(p));
	return own.length > 0 && own.every(({ effort }) => effort === "default");
});

describe("what the page with every plan says of a week's price", () => {
	it.skipIf(loneEffort.length === 0)(
		"names a model that has only one effort",
		async () => {
			const models = loneEffort.slice(0, 1);
			await open("/plans", { models, unit: "tasks", effort: "high" });
			expect(
				screen.getByText(/ has only one effort, so its tasks are priced at /),
			).toBeTruthy();
		},
	);

	it("says why a week with no price has no table", async () => {
		// Among all the models, some were never run with reasoning off.
		const models = [...COVERED_FAMILIES];
		await open("/plans", { models, unit: "tasks", effort: "none" });
		expect(screen.getByText(/^This week has no price, because /)).toBeTruthy();
		expect(screen.queryByRole("table")).toBeNull();
	});
});

describe("the way between the pages", () => {
	const fit = { any: true, amount: 640 };

	it("keeps the whole view, and moves the focus to the new page's title", async () => {
		const router = await open("/", fit, "benchmark=omniscience&promos=false");
		const { search } = router.state.location;
		await follow("Every plan", "Every plan against");
		expect(router.state.location).toMatchObject({ pathname: "/plans", search });
		expect(document.activeElement?.textContent).toBe(title());
		await follow("Your week", "holds your week");
		expect(router.state.location).toMatchObject({ pathname: "/", search });
		expect(document.activeElement?.textContent).toBe(title());
	});

	it("goes back to the link it left through", async () => {
		const router = await open("/", fit);
		await follow("See every size of week", "Every plan against");
		await follow("$5,000 of work a week", "holds your week");
		router.history.back();
		await waitFor(() => expect(title()).toContain("Every plan against"));
		expect(document.activeElement).toBe(
			screen.getByRole("link", { name: "$5,000 of work a week" }),
		);
		router.history.back();
		await waitFor(() => expect(title()).toContain("holds your week"));
		expect(document.activeElement).toBe(
			screen.getByRole("link", { name: "See every size of week" }),
		);
	});

	it("opens a size of week as the front page's own", async () => {
		const router = await open("/plans", fit, "chart=tradeoffs");
		await follow("$5,000 of work a week", "holds your week");
		expect(router.state.location.pathname).toBe("/");
		expect(router.state.location.search).toMatchObject({
			fit: { any: true, amount: 5000 },
		});
		expect(router.state.location.search.chart).toBeUndefined();
	});
});
