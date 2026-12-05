import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import {
	aliasRequired,
	boundaryForms,
	neverReported,
} from "./max-props.fixtures.mjs";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-max-props-"));
const plugin = fileURLToPath(new URL("./max-props.mjs", import.meta.url));
const pbpPlugin = fileURLToPath(
	new URL("./cognitive-complexity.mjs", import.meta.url),
);
// oxlint is vite-plus's dependency; resolve it from there so the path holds
// whether or not the installer hoists it to the project root.
const fromVitePlus = createRequire(
	createRequire(import.meta.url).resolve("vite-plus/package.json"),
);
const oxlint = join(
	dirname(fromVitePlus.resolve("oxlint/package.json")),
	"bin/oxlint",
);
afterAll(() => rmSync(directory, { recursive: true, force: true }));

// The rules the repository enforces, read from its own lint config.
const repositoryRules = {
	"props/max-props": config.lint?.rules?.["props/max-props"],
	"eslint/no-nested-ternary": config.lint?.rules?.["eslint/no-nested-ternary"],
	"pbp/no-ternary-in-test": config.lint?.rules?.["pbp/no-ternary-in-test"],
};
const LIMIT = 8;

const LintOutput = Schema.fromJsonString(
	Schema.Struct({
		diagnostics: Schema.Array(
			Schema.Struct({ filename: Schema.String, message: Schema.String }),
		),
	}),
);

function writeFixtures(root: string) {
	for (const [file, render] of Object.entries(boundaryForms)) {
		for (const [folder, count] of [
			["ok", LIMIT],
			["bad", LIMIT + 1],
		] as const) {
			mkdirSync(join(root, folder), { recursive: true });
			writeFileSync(join(root, folder, file), render(count));
		}
	}
	for (const [file, source] of Object.entries(neverReported))
		writeFileSync(join(root, "ok", file), source);
	for (const [file, source] of Object.entries(aliasRequired))
		writeFileSync(join(root, "bad", file), source);
}

function lint(target: string) {
	const configFile = join(directory, "config.json");
	writeFileSync(
		configFile,
		JSON.stringify({
			categories: { correctness: "off" },
			jsPlugins: [
				{ name: "props", specifier: plugin },
				{ name: "pbp", specifier: pbpPlugin },
			],
			rules: repositoryRules,
		}),
	);
	const result = spawnSync(
		process.execPath,
		[oxlint, "--config", configFile, "--format=json", "--threads=1", target],
		{ encoding: "utf8" },
	);
	expect(result.error).toBeUndefined();
	expect(result.status, result.stderr).toBe(1);
	return Schema.decodeUnknownSync(LintOutput)(result.stdout).diagnostics;
}

function messagesByFile(root: string) {
	const byFile = new Map<string, string[]>();
	for (const { filename, message } of lint(root)) {
		const key = filename.split("fixtures/").pop() ?? filename;
		byFile.set(key, [...(byFile.get(key) ?? []), message]);
	}
	return byFile;
}

describe("max-props", () => {
	const root = join(directory, "fixtures");
	writeFixtures(root);
	const byFile = messagesByFile(root);
	const forms = Object.keys(boundaryForms);

	it("enforces the cap at eight props", () => {
		expect(repositoryRules["props/max-props"]).toEqual([
			"error",
			{ max: LIMIT },
		]);
	});
	it.each(forms)("accepts %s at eight props", (file) => {
		expect(byFile.get(`ok/${file}`)).toBeUndefined();
	});
	it.each(forms)("reports %s once at nine props", (file) => {
		const messages = byFile.get(`bad/${file}`) ?? [];
		expect(messages).toHaveLength(1);
		expect(messages[0]).toContain(` ${LIMIT + 1} application-defined`);
	});
	it.each(Object.keys(aliasRequired))(
		"requires an import alias in %s",
		(file) => {
			expect(byFile.get(`bad/${file}`)).toEqual([
				expect.stringMatching(/alias the import/i),
			]);
		},
	);
	it.each(Object.keys(neverReported))("never reports %s", (file) => {
		expect(byFile.get(`ok/${file}`)).toBeUndefined();
	});
});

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
		const messages = lint(file).map(({ message }) => message);
		expect(messages).toEqual([expect.stringMatching(/nest ternary/i)]);
	});
});
