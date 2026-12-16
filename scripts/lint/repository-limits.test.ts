import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { runOxlint } from "./run-oxlint.ts";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-limits-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

// The config lands in a temporary directory, so each package specifier is
// resolved from here to an absolute path first.
const plugins = (config.lint?.jsPlugins ?? []).flatMap((plugin) =>
	typeof plugin === "object" && plugin.specifier.startsWith("@navhur/")
		? [
				{
					...plugin,
					specifier: fileURLToPath(import.meta.resolve(plugin.specifier)),
				},
			]
		: [],
);
const ruleIds = [
	"complexity",
	"pbp/cognitive-complexity",
	"props/max-props",
	"nested-conditional/no-nested-ternary",
] as const;
const rules = Object.fromEntries(
	ruleIds.map((id) => [id, config.lint?.rules?.[id]]),
);

function messages(file: string, source: string, expectedStatus: 0 | 1) {
	const path = join(directory, file);
	writeFileSync(path, source);
	const result = runOxlint(directory, plugins, rules, path);
	expect(result.status, result.stderr).toBe(expectedStatus);
	return JSON.parse(result.stdout).diagnostics.map(
		({ message }: { message: string }) => message,
	);
}

describe("repository lint limits", () => {
	it("allows cognitive complexity 6 and reports 7", () => {
		const checks = (count: number) => "if (x) x--;".repeat(count);
		expect(messages("ok.ts", `function f(x) { ${checks(6)} }`, 0)).toEqual([]);
		expect(messages("bad.ts", `function f(x) { ${checks(7)} }`, 1)).toEqual([
			expect.stringContaining("cognitive complexity 7"),
		]);
	});
	it("allows cyclomatic complexity 18 and reports 19", () => {
		const coalesce = (count: number) =>
			`function f(x) { return ${Array(count).fill("x").join(" ?? ")}; }`;
		expect(messages("ok.ts", coalesce(18), 0)).toEqual([]);
		expect(messages("bad.ts", coalesce(19), 1)).toEqual([
			expect.stringContaining("complexity of 19"),
		]);
	});
	it("allows eight props and reports nine", () => {
		const component = (count: number) => {
			const names = Array.from({ length: count }, (_, i) => `p${i}`);
			return `export function C({ ${names.join(", ")} }: { ${names.map((name) => `${name}: string`).join("; ")} }) { return <p>{${names.join(" + ")}}</p>; }`;
		};
		expect(messages("ok.tsx", component(8), 0)).toEqual([]);
		expect(messages("bad.tsx", component(9), 1)).toEqual([
			expect.stringContaining("9 application-defined props"),
		]);
	});
	it.each([
		"a ? (b ? 1 : 2) : 3",
		"(a ? b : c) ? 1 : 2",
		"a ? Number(b ? 1 : 2) : 3",
		"a ? [b].map((x) => (x ? 1 : 2)) : 3",
	])("reports the nested conditional in %s", (expression) => {
		const source = `export const f = (a, b, c) => (${expression});\nexport const g = (a, b) => (a ? 1 : 2) + (b ? 3 : 4);\n`;
		expect(messages("ternary.ts", source, 1)).toEqual([
			expect.stringMatching(/nest/i),
		]);
	});
});
