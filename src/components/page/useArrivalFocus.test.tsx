// @vitest-environment happy-dom
import {
	createMemoryHistory,
	RouterContextProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

function Links() {
	useArrivalFocus("title");
	return (
		<>
			<h1 id="title" tabIndex={-1}>
				Plans
			</h1>
			<a href="#first">First</a>
			<a href="#second">Second</a>
		</>
	);
}

/** A site of one page with two links, to be walked through and back. */
function site() {
	const history = createMemoryHistory({ initialEntries: ["/plans"] });
	const router = getRouter();
	router.update({ ...router.options, history });
	let visit = 0;
	function at() {
		return (
			<RouterContextProvider router={router}>
				<Links key={visit++} />
			</RouterContextProvider>
		);
	}
	const view = render(at());
	function go(move: () => void) {
		move();
		view.rerender(at());
	}
	return {
		open: (to: string) => go(() => history.push(to)),
		back: () => go(() => history.back()),
		follow: (name: string, to: string) => {
			fireEvent.click(screen.getByRole("link", { name }));
			go(() => history.push(to));
		},
	};
}

it("goes back to each visit's own link, though the address is the same", () => {
	const { open, back, follow } = site();
	follow("First", "/");
	open("/plans");
	follow("Second", "/");
	back();
	expect(document.activeElement?.textContent).toBe("Second");
	back();
	back();
	expect(document.activeElement?.textContent).toBe("First");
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
