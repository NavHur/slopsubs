// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import type { ValuePoint } from "#/domain/value";
import {
	apiPoint,
	cardFloats,
	detailsLeft,
	pointButton,
	ringOf,
	shownCard,
	valueChart,
	watchScrolls,
} from "./interactiveFixtures";
import { stubChartSize } from "./stubChartSize";

const size = { width: 960, height: 620 };
beforeEach(() => stubChartSize(size));
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

/** Two efforts of one model at the top left, and another model's bottom right. */
const cheap = apiPoint(0, 60, 0.5);
const pricier = apiPoint(0, 65, 0.8, "-pricier");
const other = apiPoint(1, 20, 8);

/** The value chart at this width, with a keyboard to drive it. */
function setup(width = 960) {
	size.width = width;
	const user = userEvent.setup();
	render(valueChart([cheap, pricier, other]));
	return user;
}

function closer() {
	return screen.getByRole("button", { name: "Close details" });
}

/** Pins `p` from the keyboard, then moves the focus into its card. */
async function enterCard(user: UserEvent, p: ValuePoint) {
	pointButton(p).focus();
	await user.keyboard("{Enter}");
	closer().focus();
}

describe("a point's card, closed from the keyboard", () => {
	it.each(["{Enter}", "{Escape}"])(
		"gives the focus back to its point on %s, without the preview",
		async (key) => {
			const user = setup();
			await enterCard(user, pricier);
			await user.keyboard(key);
			expect(document.activeElement).toBe(pointButton(pricier));
			expect(screen.queryByRole("table")).toBeNull();
		},
	);

	it("gives the focus to the point held last in a comparison", async () => {
		const user = setup();
		await enterCard(user, pricier);
		pointButton(other).focus();
		await user.keyboard("{Shift>}{Enter}{/Shift}");
		closer().focus();
		await user.keyboard("{Enter}");
		expect(document.activeElement).toBe(pointButton(other));
		expect(screen.queryByRole("table")).toBeNull();
	});

	it("leaves the focus on a control outside the card", async () => {
		const user = setup();
		await enterCard(user, pricier);
		const [name] = screen.getAllByRole("button", { name: /^Highlight/ });
		name.focus();
		await user.keyboard("{Escape}");
		expect(document.activeElement).toBe(name);
		expect(screen.queryByRole("table")).toBeNull();
	});

	it.each(["{Escape}", "{Enter}"])(
		"brings the point back into view when %s closes the card under the plot",
		async (key) => {
			const user = setup(390);
			const scrolls = watchScrolls();
			pointButton(cheap).focus();
			await user.keyboard("{Enter}");
			await vi.waitFor(() =>
				expect(scrolls).toHaveBeenLastCalledWith(shownCard()),
			);
			await user.keyboard(key);
			// The focus scrolls at once; the closing card's scroll is a frame later.
			await new Promise(requestAnimationFrame);
			expect(scrolls).toHaveBeenLastCalledWith(ringOf(cheap));
		},
	);
});

describe("a point's card, while the keyboard is in it", () => {
	it("stays the same card as the window narrows and moves it under the plot", async () => {
		const user = setup();
		await enterCard(user, cheap);
		const close = closer();
		size.width = 390;
		fireEvent(window, new Event("resize"));
		expect(cardFloats()).toBe(false);
		expect(closer()).toBe(close);
		expect(document.activeElement).toBe(close);
	});

	it("stays as it is when the mouse crosses another point", async () => {
		const user = setup();
		await enterCard(user, cheap);
		fireEvent.mouseEnter(pointButton(other));
		expect(document.activeElement).toBe(closer());
		fireEvent.mouseLeave(pointButton(other));
		expect(document.activeElement).toBe(closer());
	});
});

describe("a hovered point's preview", () => {
	it("docks away from the point that has the keyboard's focus", async () => {
		const user = setup();
		fireEvent.mouseEnter(pointButton(cheap));
		const away = detailsLeft();
		fireEvent.mouseLeave(pointButton(cheap));
		await user.tab();
		pointButton(other).focus();
		fireEvent.mouseEnter(pointButton(cheap));
		expect(detailsLeft()).toBeLessThan(away);
	});
});

describe("a held comparison's card", () => {
	it("docks away from the point the keyboard moves on to", async () => {
		const user = setup();
		pointButton(cheap).focus();
		await user.keyboard("{Enter}{ArrowRight}{Shift>}{Enter}{/Shift}");
		const away = detailsLeft();
		await user.keyboard("{ArrowDown}");
		expect(document.activeElement).toBe(pointButton(other));
		expect(detailsLeft()).toBeLessThan(away);
	});
});
