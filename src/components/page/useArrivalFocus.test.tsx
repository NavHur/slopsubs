// @vitest-environment happy-dom
import { RouterContextProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it } from "vite-plus/test";
import { getRouter } from "#/router";
import { useArrivalFocus } from "./useArrivalFocus";

afterEach(cleanup);

function Page() {
	const openedInPlace = useArrivalFocus("title");
	return (
		<h1 id="title" tabIndex={-1}>
			{openedInPlace ? "Opened by a link" : "Opened by its address"}
		</h1>
	);
}

function page() {
	return (
		<RouterContextProvider router={getRouter()}>
			<Page />
		</RouterContextProvider>
	);
}

it("moves the focus to the title of a page that a link in the site opened", () => {
	render(page());
	const title = screen.getByRole("heading", { name: "Opened by a link" });
	expect(document.activeElement).toBe(title);
});

it("leaves the focus alone on a page opened by its address", () => {
	const container = document.createElement("div");
	container.innerHTML = renderToString(page());
	document.body.append(container);
	render(page(), { container, hydrate: true });
	expect(
		screen.getByRole("heading", { name: "Opened by its address" }),
	).toBeTruthy();
	expect(document.activeElement).toBe(document.body);
});
