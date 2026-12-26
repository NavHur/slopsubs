import { describe, expect, it } from "vite-plus/test";
import { outsideRefreshScope } from "./refresh-scope.ts";

describe("outsideRefreshScope", () => {
	it("allows the generated data files", () => {
		expect(
			outsideRefreshScope([
				"src/data/benchmarks.json",
				"src/data/chart-benchmarks.json",
				"src/data/plans.json",
			]),
		).toEqual([]);
	});

	it("names code, workflow and docs changes", () => {
		expect(
			outsideRefreshScope([
				"src/data/plans.json",
				".github/workflows/verify.yml",
				"src/domain/aa-eval-index.ts",
				"docs/agents/data-refresh.md",
				"package.json",
			]),
		).toEqual([
			".github/workflows/verify.yml",
			"src/domain/aa-eval-index.ts",
			"docs/agents/data-refresh.md",
			"package.json",
		]);
	});

	it("names non-JSON files and nested paths under src/data", () => {
		expect(
			outsideRefreshScope([
				"src/data/data.test.ts",
				"src/data/index.ts",
				"src/data/nested/plans.json",
			]),
		).toEqual([
			"src/data/data.test.ts",
			"src/data/index.ts",
			"src/data/nested/plans.json",
		]);
	});
});
