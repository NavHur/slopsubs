import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { reportedMessages, runOxlint } from "./run-oxlint.ts";

const MESSAGE = "Supply the required models and costs through a fixture.";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-conditional-skip-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

function lint(
	source: string,
	path = "board.test.tsx",
	options?: { overrides: readonly object[] | undefined },
) {
	const file = join(directory, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, source);
	const result = runOxlint(
		directory,
		[
			{
				name: "fixtures",
				specifier: fileURLToPath(
					new URL("./no-conditional-skip.ts", import.meta.url),
				),
			},
		],
		options ? {} : { "fixtures/no-conditional-skip": "error" },
		file,
		options,
	);
	return reportedMessages(result);
}

// The guards that 2401c1d8, 36dfe197 and dff38e39 wrote (36dfe197 only widened
// the condition of the guard from 2401c1d8), then other spellings.
it.each([
	[
		"2401c1d8 and 36dfe197",
		`describe.skipIf(!HAS_MODELS)("the charts", () => {});`,
	],
	["dff38e39", `describe.skipIf(!isCosted)("the week", () => {});`],
	["dff38e39", `it.skipIf(!crowded)("names all", async () => {});`],
	["runIf", `it.runIf(HAS_MODELS)("names all", () => {});`],
	["a computed name", `it["skipIf"](!crowded)("names all", () => {});`],
	["a template name", `it[\`skipIf\`](!crowded)("names all", () => {});`],
	["an asserted name", `it["skipIf" as const](true)("names all", () => {});`],
	["a concatenated name", `it["skip" + "If"](true)("names all", () => {});`],
	["a substituted template", `it[\`skip\${"If"}\`](true)("a", () => {});`],
	["an assigned guard", `let maybe; ({ skipIf: maybe } = it); maybe;`],
	["a destructured guard", `const { skipIf } = it;`],
	["a renamed guard", `const { runIf: maybe } = describe;`],
	["an exported alias", `export const maybe = it.skipIf;`],
])("reports the guard of %s", (_from, source) => {
	expect(lint(source)).toEqual([MESSAGE]);
});

it.each([
	["a variable index", `const skipIf = 0; [42].at(0); [42][skipIf];`],
	["a computed variable", `const skipIf = "only"; it[skipIf]("a", () => {});`],
	["a part-computed name", `const end = "If"; it["skip" + end];`],
	["a part-computed template", `const end = "If"; it[\`skip\${end}\`];`],
	[
		"other assignment destructuring",
		`let skipIf; ({ skipIf } = { skipIf: 1 }); skipIf;`,
	],
	["other destructuring", `const { skipIf } = { skipIf: 1 };`],
])("allows %s", (_what, source) => {
	expect(lint(source)).toEqual([]);
});

const overrides = config.lint?.overrides?.filter(
	({ rules }) => rules && "fixtures/no-conditional-skip" in rules,
);

it.each([
	["src/components/board.test.tsx", [MESSAGE]],
	["src/components/testPlan.ts", [MESSAGE]],
	["src/lib/linkedPicks.test.ts", []],
])("applies the configured scope to %s", (path, expected) => {
	const source = `export const maybe = it.skipIf;`;
	expect(lint(source, path, { overrides })).toEqual(expected);
});

it("leaves plain tests alone", () => {
	expect(
		lint(`describe("the charts", () => { it("draws", () => {}); });`),
	).toEqual([]);
});
