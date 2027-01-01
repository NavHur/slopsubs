import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vite-plus/test";
import { reportedMessages, runOxlint } from "./run-oxlint.ts";

const MESSAGE = "Supply the required models and costs through a fixture.";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-conditional-skip-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

function lint(source: string) {
	const file = join(directory, "board.test.tsx");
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
		{ "fixtures/no-conditional-skip": "error" },
		file,
	);
	return reportedMessages(result);
}

// The guards that 2401c1d8 and dff38e39 wrote (36dfe197 only widened the
// condition of the first), then two other spellings.
it.each([
	["2401c1d8", `describe.skipIf(!HAS_MODELS)("the charts", () => {});`],
	["dff38e39", `describe.skipIf(!isCosted)("the week", () => {});`],
	["dff38e39", `it.skipIf(!crowded)("names all", async () => {});`],
	["runIf", `it.runIf(HAS_MODELS)("names all", () => {});`],
	["a computed name", `it["skipIf"](!crowded)("names all", () => {});`],
])("reports the guard of %s", (_from, source) => {
	expect(lint(source)).toEqual([MESSAGE]);
});

it("leaves plain tests alone", () => {
	expect(
		lint(`describe("the charts", () => { it("draws", () => {}); });`),
	).toEqual([]);
});
