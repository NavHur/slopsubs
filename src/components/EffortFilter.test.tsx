// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vite-plus/test";
import {
	type ChartView,
	parseViewSearch,
	type ReasoningLevel,
} from "#/lib/view";
import { EffortFilter } from "./EffortFilter";

afterEach(cleanup);

function Filter({ hideReasoning }: { hideReasoning: ReasoningLevel[] }) {
	const [view, setView] = useState<ChartView>(() =>
		parseViewSearch({ hideReasoning }),
	);
	return (
		<EffortFilter
			view={view}
			onViewChange={(patch) => setView({ ...view, ...patch })}
		/>
	);
}

function button(name: string | RegExp) {
	return screen.getByRole("button", { name });
}

it("hides an effort's points, and says how many are hidden once it is shut", async () => {
	render(<Filter hideReasoning={[]} />);
	await userEvent.click(button("Reasoning efforts"));
	expect(button("High").getAttribute("aria-pressed")).toBe("true");
	await userEvent.click(button("High"));
	await userEvent.click(button("Low"));
	expect(button("High").getAttribute("aria-pressed")).toBe("false");
	await userEvent.click(button("Reasoning efforts (2 hidden)"));
	expect(screen.queryByRole("button", { name: "High" })).toBeNull();
});

it("opens on the efforts that a link hides, and shows them again", async () => {
	render(<Filter hideReasoning={["max"]} />);
	await userEvent.click(button("Reasoning efforts (1 hidden)"));
	expect(button("Max").getAttribute("aria-pressed")).toBe("false");
	await userEvent.click(button("Max"));
	expect(button("Reasoning efforts")).toBeTruthy();
});
