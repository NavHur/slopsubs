// @vitest-environment happy-dom
import { RouterContextProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { planValue } from "#/domain/value";
import * as fit from "#/lib/fit";
import { parseViewSearch } from "#/lib/view";
import { getRouter } from "#/router";
import { testPlan } from "../testPlan";
import { PlansSection } from "./PlansSection";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

it("lists the plans left out when none can be sized", () => {
	const families = [...fit.ANY_FAMILIES];
	const unsized = testPlan({ label: "Unsized", families, reportedCap: null });
	vi.spyOn(fit, "planValues").mockReturnValue([planValue(unsized, [])]);
	render(
		<RouterContextProvider router={getRouter()}>
			<PlansSection view={parseViewSearch({})} onChange={vi.fn<() => void>()} />
		</RouterContextProvider>,
	);
	expect(screen.getByText("With no known cap yet: Unsized.")).toBeTruthy();
});
