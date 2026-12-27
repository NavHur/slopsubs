import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { FitSearch } from "./lib/fit";
import { getRouter } from "./router";

async function loadPage(href: string) {
	const router = getRouter();
	router.update({
		history: createMemoryHistory({ initialEntries: [href] }),
	});
	await router.load();
	return router;
}

/** Fetches the code of both pages. Run before the tests, it keeps the first
 * one that opens a page from spending its own time on that. */
export async function loadBothPages(): Promise<void> {
	await loadPage("/");
	await loadPage("/plans");
}

/** One of the site's pages, opened with this week and these params. */
export async function openPage(page: string, fit: FitSearch, params = "") {
	const query = `${params}&fit=${encodeURIComponent(JSON.stringify(fit))}`;
	// Loaded first, so render() mounts the whole page before it returns. A
	// findBy would instead race that mount against its one-second timeout.
	const router = await loadPage(`${page}?${query}`);
	render(<RouterProvider router={router} />);
	return router;
}
