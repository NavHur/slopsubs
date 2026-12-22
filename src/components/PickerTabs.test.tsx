// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { PickerPanel, type PickerTab, PickerTabs } from "./PickerTabs";
import { FamilyList, SkipToPlans } from "./Sidebar";

afterEach(cleanup);

function Picker({ start = "plans" }: { start?: PickerTab }) {
	const [tab, setTab] = useState<PickerTab>(start);
	return (
		<>
			<SkipToPlans onShowPlans={() => setTab("plans")} />
			<aside>
				<PickerTabs
					tab={tab}
					counts={{ plans: 3, models: 12 }}
					onSelect={setTab}
				/>
				<PickerPanel id="plans" tab={tab}>
					<fieldset id="plans" tabIndex={-1} aria-label="Plan list" />
				</PickerPanel>
				<PickerPanel id="models" tab={tab}>
					<FamilyList
						selected={[]}
						filters={null}
						isDefault
						coverage={{ benchmarkName: "Benchmark", scored: new Set() }}
						onSelect={() => {}}
						onReset={() => {}}
						onReveal={() => setTab("models")}
					/>
				</PickerPanel>
			</aside>
		</>
	);
}

describe("the picker tabs", () => {
	it("shows one list at a time, with each tab's count", async () => {
		render(<Picker />);
		expect(screen.getByRole("tabpanel", { name: /Plans/ })).toBeTruthy();
		expect(screen.queryByRole("tabpanel", { name: /Models/ })).toBeNull();
		await userEvent.click(screen.getByRole("tab", { name: /Models\s*12/ }));
		expect(screen.getByRole("tabpanel", { name: /Models/ })).toBeTruthy();
		expect(screen.queryByRole("tabpanel", { name: /Plans/ })).toBeNull();
	});

	it("moves between tabs with the arrow keys, as one Tab stop", async () => {
		render(<Picker />);
		screen.getByRole("tab", { name: /Plans/ }).focus();
		await userEvent.keyboard("{ArrowRight}");
		const models = screen.getByRole("tab", { name: /Models/ });
		expect(document.activeElement).toBe(models);
		expect(models.getAttribute("aria-selected")).toBe("true");
		expect(
			screen.getByRole("tab", { name: /Plans/ }).getAttribute("tabindex"),
		).toBe("-1");
	});

	it("opens the models and focuses their search on /", async () => {
		render(<Picker />);
		await userEvent.keyboard("/");
		expect(document.activeElement).toBe(
			screen.getByRole("searchbox", { name: "Find a model" }),
		);
	});

	it("opens the plans for the skip link", async () => {
		render(<Picker start="models" />);
		await userEvent.click(screen.getByRole("link", { name: "Skip to plans" }));
		expect(document.activeElement).toBe(
			screen.getByRole("group", { name: "Plan list" }),
		);
	});
});
