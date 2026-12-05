import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { runOxlint } from "./run-oxlint.ts";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-ternary-"));
const plugin = fileURLToPath(new URL("./nested-ternary.mjs", import.meta.url));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const repositoryRules = {
	"eslint/no-nested-ternary": config.lint?.rules?.["eslint/no-nested-ternary"],
	"nesting/no-indirect-nested-ternary":
		config.lint?.rules?.["nesting/no-indirect-nested-ternary"],
};

describe("no-nested-ternary", () => {
	it.each([
		"a ? (b ? 1 : 2) : 3",
		"a ? 1 : (b ? 2 : 3)",
		"(a ? b : c) ? 1 : 2",
		"(a ? b : c) === true ? 1 : 2",
		"((a ? b : c) as boolean) ? 1 : 2",
		"a ? Number(b ? 1 : 2) : 3",
		"a ? 1 : Number(b ? 2 : 3)",
	])("rejects %s", (expression) => {
		const file = join(directory, "ternary.ts");
		writeFileSync(
			file,
			`export const f = (a, b, c) => (${expression});\nexport const g = (a, b) => (a ? 1 : 2) + (b ? 3 : 4);\n`,
		);
		const result = runOxlint(
			directory,
			[{ name: "nesting", specifier: plugin }],
			repositoryRules,
			file,
		);
		expect(result.status, result.stderr).toBe(1);
		const messages = JSON.parse(result.stdout).diagnostics.map(
			({ message }: { message: string }) => message,
		);
		expect(messages).toEqual([expect.stringMatching(/nest ternary/i)]);
	});
});
