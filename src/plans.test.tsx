// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { leaderboards } from "./data";
import { hasCost } from "./domain/cost";
import { COVERED_FAMILIES } from "./lib/families";
import { requireValue } from "./lib/requireValue";
import { DEFAULT_VIEW } from "./lib/view";
import { loadBothPages, openPage } from "./pageFixtures";

beforeAll(loadBothPages);
afterEach(cleanup);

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

function skipLink(place: string): HTMLElement {
	return screen.getByRole("link", { name: `Skip to the ${place}` });
}

describe.each(["/", "/plans"])("the start of %s", (page) => {
	it("leads past the choices to what the page compares", async () => {
		await openPage(page, { any: true, amount: 250 });
		const heading = screen.getByRole("heading", { level: 1 });
		const link = skipLink("comparison");
		expect(link.getAttribute("href")).toBe(`#${heading.id}`);
		// Only what can take the focus is a place to go on from.
		expect(heading.tabIndex).toBe(-1);
	});

	it.each([
		["models", "Models"],
		["plans", "Plans"],
	])(
		"leads to the list of %s, which the address leaves out",
		async (place, name) => {
			const router = await openPage(page, { any: true, amount: 250 });
			await userEvent.click(skipLink(place));
			const list = screen.getByRole("heading", { name });
			expect(document.activeElement).toBe(list);
			expect(router.state.location.hash).toBe("");
		},
	);
});

describe("the page with every plan", () => {
	it("marks the plan that the front page answers the same week with", async () => {
		const fit = { any: true, amount: 640 };
		await openPage("/", fit);
		const [plan] = title().split(" holds your week");
		cleanup();
		await openPage("/plans", fit);
		const [marked, ...others] = markedUnder("your week");
		expect(marked).toContain(plan);
		expect(others).toEqual([]);
	});

	it("follows the week as it changes, and keeps it in the link", async () => {
		const router = await openPage("/plans", { any: true, amount: 250 });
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
			await openPage("/plans", { models, unit: "tasks", effort: "high" });
			expect(
				screen.getByText(/ has only one effort, so its tasks are priced at /),
			).toBeTruthy();
		},
	);

	it("says why a week with no price has no table", async () => {
		// Among all the models, some were never run with reasoning off.
		const models = [...COVERED_FAMILIES];
		await openPage("/plans", { models, unit: "tasks", effort: "none" });
		expect(screen.getByText(/^This week has no price\. /)).toBeTruthy();
		expect(screen.queryByRole("table")).toBeNull();
	});
});

describe("the way between the pages", () => {
	const fit = { any: true, amount: 640 };

	it("keeps the whole view, and moves the focus to the new page's title", async () => {
		const router = await openPage(
			"/",
			fit,
			"benchmark=omniscience&promos=false",
		);
		const { search } = router.state.location;
		await follow("Every plan", "Every plan against");
		expect(router.state.location).toMatchObject({ pathname: "/plans", search });
		expect(document.activeElement?.textContent).toBe(title());
		await follow("Your week", "holds your week");
		expect(router.state.location).toMatchObject({ pathname: "/", search });
		expect(document.activeElement?.textContent).toBe(title());
	});

	it("goes back to the link it left through", async () => {
		const router = await openPage("/", fit);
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
		const router = await openPage("/plans", fit, "chart=tradeoffs");
		await follow("$5,000 of work a week", "holds your week");
		expect(router.state.location.pathname).toBe("/");
		expect(router.state.location.search).toMatchObject({
			fit: { any: true, amount: 5000 },
		});
		expect(router.state.location.search.chart).toBeUndefined();
	});
});
