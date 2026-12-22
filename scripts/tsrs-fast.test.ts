import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";

test("local and CI type checks opt into the tsrs fast preset", () => {
	const read = (path: string) => readFileSync(path, "utf8");
	expect(JSON.parse(read("package.json")).scripts.lint).toContain(
		"TSRS_FAST=1 vp lint",
	);
	expect(read(".vite-hooks/pre-push")).toContain("TSRS_FAST=1 vp check");
	const checks = read(".github/workflows/verify.yml")
		.split(/^      - name:/m)
		.filter((step) => step.includes("check=vp check"));
	expect(checks).toHaveLength(2);
	for (const step of checks) expect(step).toContain('TSRS_FAST: "1"');
});
