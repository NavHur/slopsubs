import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { runOxlint } from "./run-oxlint.ts";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-svg-a11y-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

it.each(["LabelledGroupSvg", "UnmappedComponent"])(
	"checks noninteractive tabIndex on mapped SVG components: %s",
	(component) => {
		const file = join(directory, "chart.tsx");
		writeFileSync(file, `export const chart = <${component} tabIndex={0} />;`);
		const result = runOxlint(
			directory,
			[],
			{ "jsx-a11y/no-noninteractive-tabindex": "error" },
			file,
			{ settings: config.lint?.settings, plugins: config.lint?.plugins },
		);
		const expected = component === "UnmappedComponent" ? 0 : 1;
		expect(result.status, result.stderr).toBe(expected);
		expect(JSON.parse(result.stdout).diagnostics).toHaveLength(expected);
	},
);
