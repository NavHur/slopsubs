import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import webPreset from "@navhur/oxlint-rules/web-preset";
import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { reportedMessages, runOxlint } from "./run-oxlint.ts";

const LocalPlugin = Schema.Struct({
	name: Schema.String,
	specifier: Schema.String,
});

const directory = mkdtempSync(join(tmpdir(), "slopsubs-limits-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

// The config lands in a temporary directory, so each package specifier is
// resolved from here to an absolute path first.
function resolved({ name, specifier }: typeof LocalPlugin.Type) {
	return { name, specifier: fileURLToPath(import.meta.resolve(specifier)) };
}

const plugins = (webPreset.jsPlugins ?? []).flatMap((plugin) =>
	JSON.stringify(plugin).includes('"@navhur/')
		? [resolved(Schema.decodeUnknownSync(LocalPlugin)(plugin))]
		: [],
);
const ruleIds = [
	"complexity",
	"pbp/cognitive-complexity",
	"props/max-props",
	"nested-conditional/no-nested-ternary",
] as const;
const PrintedConfig = Schema.fromJsonString(
	Schema.Struct({ rules: Schema.Record(Schema.String, Schema.Json) }),
);

function effectiveRules(file: string) {
	const output = execFileSync("vp", ["lint", "--print-config", file], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
	const { rules } = Schema.decodeUnknownSync(PrintedConfig)(output);
	return Object.fromEntries(ruleIds.map((id) => [id, rules[id]]));
}

function messages(file: string, source: string, expectedStatus: 0 | 1) {
	const path = join(directory, file);
	writeFileSync(path, source);
	const result = runOxlint(directory, plugins, effectiveRules(file), path);
	expect({ status: result.status, stderr: result.stderr }).toMatchObject({
		status: expectedStatus,
	});
	return reportedMessages(result);
}

function checks(count: number) {
	return "if (x) x--;".repeat(count);
}

function coalesce(count: number) {
	return `function f(x) { return ${Array(count).fill("x").join(" ?? ")}; }`;
}

function component(count: number) {
	const names = Array.from({ length: count }, (_, i) => `p${i}`);
	return `export function C({ ${names.join(", ")} }: { ${names.map((name) => `${name}: string`).join("; ")} }) { return <p>{${names.join(" + ")}}</p>; }`;
}

describe("repository lint limits", () => {
	it("takes them from the shared preset", () => {
		expect(config.lint?.extends).toContain(webPreset);
	});
	it("allows cognitive complexity 6 and reports 7", () => {
		expect(messages("ok.ts", `function f(x) { ${checks(6)} }`, 0)).toEqual([]);
		expect(messages("bad.ts", `function f(x) { ${checks(7)} }`, 1)).toEqual([
			expect.stringContaining("cognitive complexity 7"),
		]);
	});
	it("allows cyclomatic complexity 18 and reports 19", () => {
		expect(messages("ok.ts", coalesce(18), 0)).toEqual([]);
		expect(messages("bad.ts", coalesce(19), 1)).toEqual([
			expect.stringContaining("complexity of 19"),
		]);
	});
	it("allows eight props and reports nine", () => {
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
