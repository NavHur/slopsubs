// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { PageFooter } from "./PageFooter";

afterEach(cleanup);

function linkTo(name: string) {
	return screen.getByRole("link", { name }).getAttribute("href");
}

describe("PageFooter", () => {
	it("links whoever estimated a cap", () => {
		render(
			<PageFooter
				benchmark={BENCHMARK_VIEWS.frontiercode}
				fetchedAt="2026-11-10T00:00:00Z"
			>
				Each plan names its own.
			</PageFooter>,
		);
		expect(linkTo("Theo's numbers")).toContain("youtube.com");
		expect(linkTo("mypriors' plan builder")).toContain("mypriors.com");
		expect(linkTo("Z.ai's credit rates")).toBe(
			"https://docs.z.ai/devpack/overview",
		);
		expect(linkTo("our own gauge readings")).toContain("research/plans.md");
	});

	it("links the benchmark's scores, and its costs when they come from elsewhere", () => {
		const { frontiercode } = BENCHMARK_VIEWS;
		const costSource = {
			name: "Cost Source",
			url: "https://example.com/costs",
		};
		render(
			<PageFooter
				benchmark={{ ...frontiercode, costSource }}
				fetchedAt="2026-11-10T00:00:00Z"
			>
				Each plan names its own.
			</PageFooter>,
		);
		expect(linkTo(frontiercode.source.name)).toBe(frontiercode.source.url);
		expect(linkTo("Cost Source")).toBe("https://example.com/costs");
	});

	it("says when the data last changed", () => {
		render(
			<PageFooter
				benchmark={BENCHMARK_VIEWS.intelligence}
				fetchedAt="2026-11-10T00:00:00Z"
			>
				Each plan names its own.
			</PageFooter>,
		);
		const day = document.querySelector("time");
		expect(day?.getAttribute("datetime")).toBe("2026-11-10T00:00:00Z");
		expect(day?.textContent).toContain("Nov 10, 2026");
	});
});
