// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { BENCHMARK_VIEWS, type BenchmarkView } from "#/lib/benchmarks";
import { PageFooter } from "./PageFooter";

afterEach(cleanup);

function mount(benchmark: BenchmarkView) {
	render(
		<PageFooter benchmark={benchmark} fetchedAt="2026-11-10T00:00:00Z">
			Each plan names its own.
		</PageFooter>,
	);
}

function linkTo(name: string) {
	return screen.getByRole("link", { name }).getAttribute("href");
}

it("links whoever estimated a cap", () => {
	mount(BENCHMARK_VIEWS.frontiercode);
	expect(linkTo("Theo's numbers")).toContain("youtube.com");
	expect(linkTo("mypriors' plan builder")).toContain("mypriors.com");
	expect(linkTo("Z.ai's credit rates")).toBe(
		"https://docs.z.ai/devpack/overview",
	);
	expect(linkTo("our own gauge readings")).toContain("research/plans.md");
});

it("links the benchmark's own source, and whoever fills its gaps", () => {
	const { frontiercode } = BENCHMARK_VIEWS;
	const fallbackSource = {
		name: "Gap Filler",
		url: "https://example.com/tokens",
	};
	mount({ ...frontiercode, fallbackSource });
	expect(linkTo(frontiercode.source.name)).toBe(frontiercode.source.url);
	expect(linkTo("Gap Filler")).toBe("https://example.com/tokens");
});

it("credits nobody else where one source gives every figure", () => {
	mount(BENCHMARK_VIEWS["aa-briefcase"]);
	expect(screen.getByText(/^The AA Briefcase figures/).textContent).toBe(
		"The AA Briefcase figures come from Artificial Analysis.",
	);
});

it("says when the data last changed", () => {
	mount(BENCHMARK_VIEWS.intelligence);
	const day = document.querySelector("time");
	expect(day?.getAttribute("datetime")).toBe("2026-11-10T00:00:00Z");
	expect(day?.textContent).toContain("Nov 10, 2026");
});
