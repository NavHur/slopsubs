// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import { familyName, FRONTIER_FAMILIES } from "#/lib/families";
import { requireValue } from "#/lib/requireValue";
import { planId, testPlan } from "../testPlan";
import { Picking } from "./PickingFixture";
import { checkbox, row } from "./planRowFixtures";

afterEach(cleanup);

const [scored, unscored] = FRONTIER_FAMILIES;

/** A plan somebody estimated, with one model boosted. */
const estimated = testPlan({
	id: planId("estimated"),
	label: "Estimated",
	families: [scored],
	reportedCap: {
		weeklyCapApiUsdByFamily: { [scored]: 60 },
		boostByFamily: {
			[scored]: {
				factor: 3,
				note: "Three times the usage for now",
				url: "https://example.com/boost",
			},
		},
		by: "Someone",
		url: "https://example.com/cap",
		basis: "13x its price in usage",
	},
});

/** A plan whose vendor publishes an allowance for its model. */
const published = testPlan({
	id: planId("published"),
	label: "Published",
	families: [scored],
	publishedAllowance: {
		apiUsdPerMonthByFamily: { [scored]: 100 },
		url: "https://example.com/allowance",
		basis: "Per-model monthly usage",
	},
});

/** A plan whose vendor publishes an allowance for none of its models. */
const uncovered = testPlan({
	id: planId("uncovered"),
	label: "Uncovered",
	families: [scored],
	publishedAllowance: {
		apiUsdPerMonthByFamily: { [unscored]: 100 },
		url: "https://example.com/allowance",
		basis: "Per-model monthly usage",
	},
});

function plan(id: string, overrides: Partial<Plan> = {}): Plan {
	return { ...estimated, id: planId(id), label: id, ...overrides };
}

/** The checkboxes' names, top to bottom. */
function listed(): string[] {
	return screen
		.getAllByRole("checkbox")
		.map((box) => box.closest("label")?.textContent.split(" $")[0] ?? "");
}

describe("the plans to pick from", () => {
	it("puts the picked ones first, and keeps them there while the list is open", async () => {
		const plans = [plan("Alpha"), plan("Beta"), plan("Gamma")];
		render(<Picking plans={plans} picked={[planId("Beta")]} />);
		expect(listed()).toEqual(["Beta", "Alpha", "Gamma"]);
		await userEvent.click(checkbox("Beta"));
		await userEvent.click(checkbox("Gamma"));
		expect(listed()).toEqual(["Beta", "Alpha", "Gamma"]);
		expect(checkbox("Beta").checked).toBe(false);
		expect(checkbox("Gamma").checked).toBe(true);
	});

	it("groups the others under their vendor", () => {
		const plans = [
			plan("Alpha", { vendor: "One" }),
			plan("Beta", { vendor: "Two" }),
			plan("Gamma", { vendor: "One" }),
		];
		render(<Picking plans={plans} />);
		expect(listed()).toEqual(["Alpha", "Gamma", "Beta"]);
		const vendors = screen.getAllByRole("heading").map((h) => h.textContent);
		expect(vendors).toEqual(["One", "Two"]);
	});
});

/** The mark beside a label or a figure. Its clip has an id of its own. */
function markIn(element: HTMLElement): string {
	const mark = requireValue(element.querySelector("svg"), "a cap's mark");
	return mark.innerHTML.replaceAll(/(?:id="|url\(#)[^")]+/g, "");
}

it("marks each multiple as the key marks the way its cap is known", () => {
	render(<Picking plans={[estimated, published]} />);
	const marks = [
		["Estimated", "Estimated cap"],
		["Published", "Published or measured cap"],
	].map(([label, meaning]) => {
		const [multiple] = within(row(label)).getAllByRole("link");
		const key = screen.getByText(meaning, { selector: "div > span" });
		expect(markIn(multiple)).toBe(markIn(key));
		return markIn(key);
	});
	expect(new Set(marks).size).toBe(marks.length);
});

describe("a plan's figures", () => {
	it("link a multiple to its cap's source, and a boost to its own", () => {
		render(<Picking plans={[estimated]} />);
		const cap = within(row("Estimated")).getByRole("link", {
			name: /^\d+× Estimated cap$/,
		});
		expect(cap.getAttribute("href")).toBe("https://example.com/cap");
		expect(cap.title).toBe("13x its price in usage. Not measured by us yet.");
		const boost = screen.getByRole("link", {
			name: `${familyName(scored)} 3×`,
		});
		expect(boost.getAttribute("href")).toBe("https://example.com/boost");
		expect(boost.title).toBe("Three times the usage for now");
	});

	it("say there is no multiple when the cap covers none of its models", () => {
		render(<Picking plans={[uncovered]} />);
		expect(row("Uncovered").textContent).toContain("no multiple");
		expect(row("Uncovered").textContent).not.toContain("Infinity");
	});

	it("say credit, and explain it, only for a plan that sells credit", () => {
		const credit = plan("Credits", { allowanceKind: "credit" });
		const { rerender } = render(<Picking plans={[estimated, credit]} />);
		expect(row("Credits").textContent).toContain("$20 credit");
		expect(row("Estimated").textContent).not.toContain("credit");
		expect(screen.getByText(/A credit plan sells/)).toBeTruthy();
		rerender(<Picking plans={[estimated]} />);
		expect(screen.queryByText(/A credit plan sells/)).toBeNull();
	});

	it("star a price from somebody else, and say whose", () => {
		const second = plan("Secondhand", { confidence: "secondary" });
		const { rerender } = render(<Picking plans={[estimated, second]} />);
		expect(row("Secondhand").textContent).toContain("$20*");
		expect(row("Estimated").textContent).not.toContain("*");
		expect(screen.getByText(/from secondary sources/)).toBeTruthy();
		rerender(<Picking plans={[estimated]} />);
		expect(screen.queryByText(/secondary sources/)).toBeNull();
	});
});

/** Where each link to a price leads, by the name it has. */
function pricePages() {
	const links = screen.queryAllByRole("link", { name: /: Pricing$/ });
	return Object.fromEntries(
		links.map((link) => [link.textContent, link.getAttribute("href")]),
	);
}

describe("the page a price is read on", () => {
	const page = "https://example.com/plans";
	const small = plan("Small", { vendor: "One", sourceUrl: page });

	it("is linked once, by the vendor's name, when it prices all its plans", () => {
		const large = plan("Large", { vendor: "One", sourceUrl: page });
		render(<Picking plans={[small, large]} />);
		expect(pricePages()).toEqual({ "One: Pricing": page });
	});

	it("is linked by each plan when its vendor has several", () => {
		const other = "https://example.com/large";
		const large = plan("Large", { vendor: "One", sourceUrl: other });
		render(<Picking plans={[small, large]} />);
		expect(pricePages()).toEqual({
			"Small: Pricing": page,
			"Large: Pricing": other,
		});
	});

	it("is linked by a picked plan, sized or not, which has no vendor over it", () => {
		const unsized = testPlan({ id: planId("unsized"), label: "Unsized" });
		render(
			<Picking plans={[small, unsized]} picked={[small.id, unsized.id]} />,
		);
		expect(pricePages()).toEqual({
			"Small: Pricing": page,
			"Unsized: Pricing": unsized.sourceUrl,
		});
	});
});

describe("plans with no known cap", () => {
	const unmeasured = testPlan({
		id: planId("unmeasured"),
		label: "Unmeasured",
		families: [scored, unscored],
		limits: "5x higher usage limits",
	});

	it("wait apart from the rest, with their models and the vendor's limits", () => {
		render(<Picking plans={[estimated, unmeasured]} />);
		expect(listed()).toEqual(["Estimated"]);
		expect(screen.getByText("Not yet measured (1)")).toBeTruthy();
		expect(
			screen.getByText(`${familyName(scored)}, ${familyName(unscored)}`),
		).toBeTruthy();
		// A tooltip alone would leave out touch and keyboard.
		const limits = screen.getByLabelText("Limits for Unmeasured");
		expect(limits.closest("details")?.textContent).toContain(
			"5x higher usage limits",
		);
	});

	it("can still be unpicked when a link picked one", async () => {
		render(
			<Picking plans={[estimated, unmeasured]} picked={[unmeasured.id]} />,
		);
		expect(row("Unmeasured").textContent).toContain("no known cap");
		await userEvent.click(checkbox("Unmeasured"));
		expect(checkbox("Unmeasured").checked).toBe(false);
	});
});
