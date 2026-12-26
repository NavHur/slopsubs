// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vite-plus/test";
import { PickerPanel, type PickerTab, PickerTabs } from "./PickerTabs";

afterEach(cleanup);

function Lists() {
	const [tab, setTab] = useState<PickerTab>("plans");
	return (
		<>
			<PickerTabs
				tab={tab}
				counts={{ plans: 3, models: 12 }}
				onSelect={setTab}
			/>
			<PickerPanel tab={tab}>The {tab} list</PickerPanel>
		</>
	);
}

it("shows one list at a time, each tab with its count", async () => {
	render(<Lists />);
	const plans = screen.getByRole("tabpanel", { name: "Plans 3" });
	expect(plans.textContent).toBe("The plans list");
	await userEvent.click(screen.getByRole("tab", { name: "Models 12" }));
	const models = screen.getByRole("tabpanel", { name: "Models 12" });
	expect(models.textContent).toBe("The models list");
	expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
});

it("moves between the tabs with the arrow keys, as one Tab stop", async () => {
	render(<Lists />);
	const models = screen.getByRole("tab", { name: "Models 12" });
	await userEvent.keyboard("{Tab}{ArrowRight}");
	expect(document.activeElement).toBe(models);
	expect(models.getAttribute("aria-selected")).toBe("true");
	await userEvent.tab({ shift: true });
	expect(document.activeElement).toBe(document.body);
	await userEvent.tab();
	expect(document.activeElement).toBe(models);
});
