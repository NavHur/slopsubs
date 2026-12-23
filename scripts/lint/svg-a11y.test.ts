import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reactPreset } from "@navhur/oxlint-rules/web-preset";
import { afterAll, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { reportedMessages, runOxlint } from "./run-oxlint.ts";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-svg-a11y-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

function tabIndexDiagnostics(component: string) {
	const file = join(directory, "chart.tsx");
	writeFileSync(file, `export const chart = <${component} tabIndex={0} />;`);
	const result = runOxlint(
		directory,
		[],
		{ "jsx-a11y/no-noninteractive-tabindex": "error" },
		file,
		{ settings: config.lint?.settings, plugins: reactPreset.plugins },
	);
	return {
		status: result.status,
		count: reportedMessages(result).length,
	};
}

it("reports tabIndex on LabelledGroupSvg as on <svg>", () => {
	const { status, count } = tabIndexDiagnostics("LabelledGroupSvg");
	expect(status).toBe(1);
	expect(count).toBe(1);
});

it("does not check an unmapped component", () => {
	const { status, count } = tabIndexDiagnostics("UnmappedComponent");
	expect(status).toBe(0);
	expect(count).toBe(0);
});
