// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { FamilyList } from "./FamilyList";
import { PickerPanel, type PickerTab, PickerTabs } from "./PickerTabs";
import { SkipToPlans } from "./SkipToPlans";

afterEach(cleanup);

function Picker({ start = "plans" }: { start?: PickerTab }) {
	const [tab, setTab] = useState<PickerTab>(start);
	return (
		<>
			<SkipToPlans onShowPlans={() => setTab("plans")} />
			<Lists tab={tab} onSelect={setTab} />
		</>
	);
}

type ListsProps = { tab: PickerTab; onSelect: (tab: PickerTab) => void };

function Lists({ tab, onSelect }: ListsProps) {
	return (
		<aside>
			<PickerTabs
				tab={tab}
				counts={{ plans: 3, models: 12 }}
				onSelect={onSelect}
			/>
			<PickerPanel id="plans" tab={tab}>
				<fieldset id="plans" tabIndex={-1} aria-label="Plan list" />
			</PickerPanel>
			<ModelsPanel tab={tab} onSelect={onSelect} />
		</aside>
	);
}

function ModelsPanel({ tab, onSelect }: ListsProps) {
	return (
		<PickerPanel id="models" tab={tab}>
			<FamilyList
				selected={[]}
				filters={null}
				isDefault
				coverage={{
					benchmarkName: "Benchmark",
					scored: new Set(),
					plotted: new Set(),
				}}
				onSelect={vi.fn<() => void>()}
				onReset={vi.fn<() => void>()}
				onReveal={() => onSelect("models")}
			/>
		</PickerPanel>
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
