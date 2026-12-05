import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import {
	aliasRequired,
	boundaryForms,
	neverReported,
} from "./max-props.fixtures.mjs";
import { runOxlint } from "./run-oxlint.ts";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-max-props-"));
const plugin = fileURLToPath(new URL("./max-props.mjs", import.meta.url));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

// The rules the repository enforces, read from its own lint config.
const repositoryRules = {
	"props/max-props": config.lint?.rules?.["props/max-props"],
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
	const result = runOxlint(
		directory,
		[{ name: "props", specifier: plugin }],
		repositoryRules,
		target,
	);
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
