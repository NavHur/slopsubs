// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { type FitSearch, fitInputs } from "#/lib/fit";
import { requireValue } from "#/lib/requireValue";
import { PlanFitSection } from "./PlanFitSection";
import type { ChartsAction } from "./QuizResult";

afterEach(cleanup);

/** Charts with nothing checked; these tests leave them alone. */
const NO_CHARTS: ChartsAction = {
	shown: { plans: [], families: [], api: true, hiddenReasoning: [] },
	onShow: vi.fn<() => void>(),
};

/**
 * The section as the index route mounts it: `fit` is the URL's param and
 * `onChange` the URL write. The test plays the router, handing back what was
 * written.
 */
function mountSection() {
	const onChange = vi.fn<(fit: FitSearch) => void>();
	const view = render(
		<PlanFitSection
			benchmark="intelligence"
			promos={false}
			fit={undefined}
			onChange={onChange}
			charts={NO_CHARTS}
		/>,
	);
	function lastWritten() {
		return requireValue(onChange.mock.lastCall?.[0], "a written fit");
	}
	/** The router applying the section's latest URL write. */
	function applyWrite() {
		view.rerender(
			<PlanFitSection
				benchmark="intelligence"
				promos={false}
				fit={lastWritten()}
				onChange={onChange}
				charts={NO_CHARTS}
			/>,
		);
	}
	return { onChange, applyWrite, lastWritten, user: userEvent.setup() };
}

function press(name: string) {
	return screen.getByRole("button", { name });
}
function amountField() {
	return screen.getByLabelText(/API-priced spend a week/);
}

type User = ReturnType<typeof userEvent.setup>;

/** Finishes the quiz from its first question, accepting each as it opens. */
async function acceptAll(user: User) {
	await user.click(press("Next"));
	await user.click(press("Next"));
	await user.click(press("See my plan"));
}

async function typeAmount(user: User, amount: string) {
	await user.clear(amountField());
	await user.type(amountField(), amount);
	await user.click(press("Next"));
}

/** Models: Fable alone, in place of the starting Opus. */
async function pickFableAlone(user: User) {
	await user.click(press("Fable 5.2"));
	await user.click(press("Opus 5.6"));
	expect(press("Fable 5.2").getAttribute("aria-pressed")).toBe("true");
	expect(press("Opus 5.6").getAttribute("aria-pressed")).toBe("false");
	await user.click(press("Next"));
}

/** The result for Fable's $500 week, with focus still on the title. */
function expectFableResult(title: HTMLElement) {
	expect(screen.queryByText("1 of 3")).toBeNull();
	expect(screen.getByText(/Claude Ultra fits with/)).toBeTruthy();
	expect(document.activeElement).toBe(title);
}

describe("PlanFitSection, answered by a visitor", () => {
	it("writes the URL once, on finishing, and shows the ranked result for it", async () => {
		const { onChange, applyWrite, lastWritten, user } = mountSection();
		await pickFableAlone(user);
		// Usage: $500 of API spend a week.
		await typeAmount(user, "500");

		// Budget: skipped. Nothing is in the URL until the quiz is done.
		expect(screen.getByText("3 of 3")).toBeTruthy();
		expect(onChange).not.toHaveBeenCalled();
		await user.click(press("See my plan"));

		expect(onChange).toHaveBeenCalledTimes(1);
		expectFableWritten(lastWritten());
		expectResultHeld(applyWrite);
	});

	it("updates the URL and the result when an answer changes", async () => {
		const section = mountSection();
		await expectUnchangedFinish(section);
		await expectRaisedBudget(section);
		expect(section.onChange).toHaveBeenCalledTimes(2);
	});
});

function expectFableWritten(fit: FitSearch) {
	expect(fitInputs(fit)).toMatchObject({
		any: false,
		models: ["claude-fable-5-2"],
		unit: "apiUsd",
		amount: 500,
		budget: null,
	});
}

// The router commits the write later: until then the quiz neither falls back
// to its first question nor lets focus drop to the page.
function expectResultHeld(applyWrite: () => void) {
	const title = screen.getByRole("heading", { name: "Which plan fits" });
	expectFableResult(title);
	applyWrite();
	expectFableResult(title);
	expect(
		screen.getByText("Fable 5.2 · $500 of API usage a week · no budget"),
	).toBeTruthy();
}

type Section = ReturnType<typeof mountSection>;

/** The starting answers, every question accepted as it opens. */
async function expectUnchangedFinish({
	applyWrite,
	lastWritten,
	user,
}: Section) {
	await acceptAll(user);
	expect(fitInputs(lastWritten())).toMatchObject({
		models: ["claude-opus-5-6"],
		amount: 250,
		budget: null,
	});
	applyWrite();
	expect(screen.getByText(/Claude Pro fits with/)).toBeTruthy();
}

/** Change answers: the quiz reopens on the answers given, URL untouched. */
async function reopenAtUsage({ onChange, user }: Section) {
	await user.click(press("Change answers"));
	expect(onChange).toHaveBeenCalledTimes(1);
	await user.click(press("Next"));
	expect(amountField()).toHaveProperty("value", "250");
}

async function expectRaisedBudget(section: Section) {
	const { onChange, applyWrite, lastWritten, user } = section;
	await reopenAtUsage(section);
	await typeAmount(user, "500");
	await user.type(screen.getByLabelText(/Monthly budget/), "50");
	await user.click(press("See my plan"));

	expect(onChange).toHaveBeenCalledTimes(2);
	expect(fitInputs(lastWritten())).toMatchObject({ amount: 500, budget: 50 });
	applyWrite();
	expectOverBudget();
}

function expectOverBudget() {
	expect(screen.getByText(/Over your budget:/)).toBeTruthy();
	expect(screen.queryByText(/Claude Pro fits with/)).toBeNull();
	expect(
		screen.getByText("Opus 5.6 · $500 of API usage a week · up to $50 a month"),
	).toBeTruthy();
}

/** Kimi K3 alone, picked from More models, which is closed again. */
async function pickKimiAlone(user: User) {
	expect(screen.queryByRole("button", { name: "Kimi K3" })).toBeNull();
	await user.click(press("More models"));
	await user.click(press("Kimi K3"));
	await user.click(press("Opus 5.6"));
	await user.click(press("More models"));
}

describe("PlanFitSection's More models", () => {
	it("ranks plans for a model picked there, which stays in sight once closed", async () => {
		const { applyWrite, lastWritten, user } = mountSection();
		await pickKimiAlone(user);
		expect(press("Kimi K3").getAttribute("aria-pressed")).toBe("true");
		expect(screen.queryByRole("button", { name: "GLM-5.3" })).toBeNull();

		await acceptAll(user);
		expect(lastWritten().models).toEqual(["kimi-k3"]);
		applyWrite();
		expect(
			screen.getByText("Kimi K3 · $250 of API usage a week · no budget"),
		).toBeTruthy();
	});

	it("keeps focus in the picker on unpicking a model while closed", async () => {
		const { user } = mountSection();
		await user.click(press("More models"));
		await user.click(press("Kimi K3"));
		await user.click(press("More models"));

		press("Kimi K3").focus();
		await user.keyboard(" ");
		expect(screen.queryByRole("button", { name: "Kimi K3" })).toBeNull();
		expect(document.activeElement).toBe(press("More models"));
	});

	it("leaves a picked model for Any flagship", async () => {
		const { user } = mountSection();
		await user.click(press("More models"));
		await user.click(press("Kimi K3"));
		await user.click(press("Any flagship"));
		expect(press("Kimi K3").getAttribute("aria-pressed")).toBe("false");
	});
});

function shareField(name: RegExp) {
	return screen.getByRole("spinbutton", { name });
}

/** The models question with Opus and Fable both picked. */
async function openShares() {
	const section = mountSection();
	await section.user.click(press("Fable 5.2"));
	return section;
}

async function typeShare(user: User, share: string) {
	const fable = shareField(/Fable 5.2/);
	await user.clear(fable);
	await user.type(fable, share);
	expect(fable).toHaveProperty("value", share);
	return fable;
}

describe("PlanFitSection, a model share", () => {
	it("takes a tiny share as typed and finishes with that weight", async () => {
		const { lastWritten, user } = await openShares();
		const fable = await typeShare(user, "0.04");

		expect(fable.getAttribute("aria-invalid")).toBeNull();
		expect(document.body.textContent).toContain("Fable 5.2 <1%");
		await acceptAll(user);
		expect(lastWritten().weights).toEqual({ "claude-fable-5-2": 0.04 });
	});

	it("keeps a typed 0 in sight, with the error, and blocks finishing", async () => {
		const { onChange, user } = await openShares();
		const fable = await typeShare(user, "0");

		expect(fable.getAttribute("aria-invalid")).toBe("true");
		expect(screen.getByRole("alert").textContent).toContain("above 0%");
		await user.click(press("Next"));
		expect(screen.getByText("1 of 3")).toBeTruthy();
		expect(onChange).not.toHaveBeenCalled();
	});
});
