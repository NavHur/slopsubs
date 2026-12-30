// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import type { FitSearch } from "#/lib/fit";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import type { ComparedView } from "../page/useComparison";
import {
	answer,
	button,
	columnNames,
	findButton,
	huge,
	isPressed,
	large,
	medium,
	PLANS,
	RARER,
	rarer,
	small,
	title,
	USUAL,
	usual,
	verdict,
} from "../week/weekFixtures";

afterEach(cleanup);

/** Compares some of these plans on a week, or what the page picks. */
function mount(
	fit: FitSearch,
	compared?: readonly Plan[],
	plans: readonly Plan[] = PLANS,
) {
	const onWrite = vi.fn<(patch: Partial<ComparedView>) => void>();
	render(
		<LinkedComparison
			plans={plans}
			fit={fit}
			compared={compared?.map(({ id }) => id)}
			onWrite={onWrite}
		/>,
	);
	return onWrite;
}

function pageTitle() {
	return screen.getByRole("heading", { level: 1 });
}

describe("a compared plan's Remove button", () => {
	it("takes it out, and leaves the focus on the next one's", () => {
		const onWrite = mount({ amount: 800 }, [small, medium, large]);
		fireEvent.click(button("Remove Small"));
		expect(columnNames()).toEqual(["Medium", "Large", "Pay per token"]);
		expect(onWrite).toHaveBeenLastCalledWith({ plans: [large.id, medium.id] });
		expect(document.activeElement).toBe(button("Remove Medium"));
	});

	it("takes paying per token out too", () => {
		const onWrite = mount({ amount: 800 }, [medium]);
		fireEvent.click(button("Remove Pay per token"));
		expect(columnNames()).toEqual(["Medium"]);
		expect(onWrite).toHaveBeenLastCalledWith({ api: false });
		expect(document.activeElement).toBe(button("Remove Medium"));
	});

	it("leaves the focus on the title after the last one, and a plan to start from", () => {
		mount({ amount: 800 }, [small]);
		fireEvent.click(button("Remove Pay per token"));
		fireEvent.click(button("Remove Small"));
		expect(document.activeElement).toBe(pageTitle());
		expect(answer()).toBe(
			"Pick the plans to compare. Medium holds your week for $50 a month. Add Medium",
		);
	});
});

describe("the place beside the compared plans", () => {
	it("opens the list of plans, even with nothing compared", () => {
		mount({ amount: 800 }, []);
		fireEvent.click(button("Remove Pay per token"));
		fireEvent.click(button("Add a plan"));
		fireEvent.click(button("Small $20"));
		expect(columnNames()).toEqual(["Small"]);
	});
});

describe("the price range under Add a plan", () => {
	it("stars a price from another's source, and says what the star means", () => {
		const deal = { ...small, confidence: "secondary" as const };
		mount({ amount: 800 }, [], [deal, large]);
		expect(screen.getByText("2 plans, from $20* to $100 a month")).toBeTruthy();
		expect(screen.getByText(/The price comes from secondary/)).toBeTruthy();
	});

	it("is left out while there are no plans", () => {
		mount({ amount: 800 }, [], []);
		expect(screen.queryByText(/plans, from/)).toBeNull();
	});
});

describe("a compared plan's Swap button", () => {
	it("puts each pressed plan in its place, and leaves the others", () => {
		const onWrite = mount({ amount: 800 }, [small, large], [...PLANS, huge]);
		fireEvent.click(button("Swap Small"));
		expect(
			screen.getByText("Press a plan to put in place of Small."),
		).toBeTruthy();
		fireEvent.click(button("Medium $50"));
		expect(columnNames()).toEqual(["Medium", "Large", "Pay per token"]);
		fireEvent.click(button("Huge $200"));
		expect(columnNames()).toEqual(["Large", "Huge", "Pay per token"]);
		expect(onWrite).toHaveBeenLastCalledWith({ plans: [large.id, huge.id] });
	});

	it("gives way to adding once its plan is taken out", () => {
		mount({ amount: 800 }, [small, large]);
		fireEvent.click(button("Swap Small"));
		fireEvent.click(button("Small $20"));
		expect(screen.queryByText(/in place of/)).toBeNull();
		fireEvent.click(button("Medium $50"));
		expect(columnNames()).toEqual(["Medium", "Large", "Pay per token"]);
	});

	it("keeps a pressed plan that is compared, and drops the swapped one", () => {
		mount({ amount: 800 }, [small, large]);
		fireEvent.click(button("Swap Small"));
		fireEvent.click(button("Large $100"));
		expect(columnNames()).toEqual(["Large", "Pay per token"]);
		expect(screen.queryByText(/in place of/)).toBeNull();
	});

	it("leaves the focus on the answer when the list closes without it", () => {
		mount({ amount: 800 }, [small]);
		fireEvent.click(button("Swap Small"));
		fireEvent.click(button("Medium $50"));
		button("Done").focus();
		fireEvent.click(button("Done"));
		expect(document.activeElement).toBe(pageTitle());
	});
});

function clearButton(): HTMLElement {
	return screen.getByRole("button", { name: "Clear the plans" });
}

describe("a swap whose plan leaves the comparison", () => {
	it.each([
		["taken out in the list", () => button("Small $20")],
		["cleared", clearButton],
		["removed at its box", () => button("Remove Small")],
	])("stays ended once it is %s and picked again", (_, takeOut) => {
		mount({ amount: 800 }, [small]);
		fireEvent.click(button("Swap Small"));
		fireEvent.click(takeOut());
		fireEvent.click(button("Small $20"));
		expect(screen.queryByText(/in place of/)).toBeNull();
		fireEvent.click(button("Medium $50"));
		expect(columnNames()).toEqual(["Small", "Medium", "Pay per token"]);
	});
});

describe("a plan that does better than the compared ones", () => {
	it("is offered, and joins them", () => {
		mount({ amount: 800 }, [small]);
		expect(answer()).toBe(
			"Small runs out around Friday. Medium holds it for $50 a month. Add Medium",
		);
		fireEvent.click(button("Add Medium"));
		expect(columnNames()).toEqual(["Small", "Medium", "Pay per token"]);
		expect(title()).toBe("Medium holds your week for $50 a month.");
		expect(document.activeElement).toBe(pageTitle());
	});

	it("is offered beside a dearer one that holds the week", () => {
		mount({ amount: 800 }, [small, large]);
		expect(answer()).toBe(
			"Of these, Large holds your week for the least, $100 a month. Medium holds it for $50 a month. Add Medium",
		);
	});
});

describe("a compared plan that can't run the week", () => {
	it("offers one that it runs, which joins the others", async () => {
		const onWrite = mount({ among: [rarer], amount: 100 }, [small, large]);
		expect(verdict("Small")).toBe(`Doesn't run ${RARER}`);
		fireEvent.click(button(`Add ${USUAL} to Small`));
		expect(verdict("Small")).toBe("About 80% to spare");
		expect(findButton(`Drop ${USUAL}`)).toBeTruthy();
		expect(findButton(`Drop ${RARER}`)).toBeTruthy();
		expect(document.activeElement?.textContent).toBe("Small");
		await waitFor(() => expect(onWrite).toHaveBeenCalled());
	});

	it("offers none while the models share the week, which needs them all", () => {
		mount({ models: [usual, rarer], amount: 100 }, [small, large]);
		expect(verdict("Small")).toBe(`Doesn't run ${RARER}`);
		expect(findButton(`Add ${USUAL} to Small`)).toBeNull();
		expect(findButton(`Add ${RARER} to Small`)).toBeNull();
	});
});

describe("the plan already paid for", () => {
	it("is marked in its column, weighed over the boxes, and goes in the link", async () => {
		const onWrite = mount({ amount: 250 }, [small, large]);
		fireEvent.click(button("I pay for this, Large"));
		expect(isPressed("I pay for this, Large")).toBe(true);
		expect(answer()).toContain(
			"You pay for Large. Switch. Small holds your week too, for $80 a month less.",
		);
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { amount: 250, have: large.id },
			}),
		);
		fireEvent.click(button("I pay for this, Large"));
		expect(answer()).not.toContain("You pay");
	});

	it("is one at a time", () => {
		mount({ amount: 250, have: large.id }, [small, large]);
		fireEvent.click(button("I pay for this, Small"));
		expect(isPressed("I pay for this, Small")).toBe(true);
		expect(isPressed("I pay for this, Large")).toBe(false);
		expect(answer()).toContain(
			"You pay for Small. Keep it. Nothing cheaper holds your week.",
		);
	});

	it("joins what the page picks, and takes the focus to the title when it leaves", async () => {
		mount({ amount: 250, have: huge.id }, undefined, [...PLANS, huge]);
		expect(columnNames()).toContain("Huge");
		button("I pay for this, Huge").focus();
		fireEvent.click(button("I pay for this, Huge"));
		expect(columnNames()).not.toContain("Huge");
		await waitFor(() => expect(document.activeElement).toBe(pageTitle()));
	});

	it("is weighed even where it isn't compared", () => {
		mount({ amount: 250, have: large.id }, [small]);
		expect(columnNames()).toEqual(["Small", "Pay per token"]);
		expect(answer()).toContain("You pay for Large. Switch.");
	});
});
