import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vite-plus/test";
import config from "../../vite.config.ts";
import { reportedMessages, runOxlint } from "./run-oxlint.ts";

const directory = mkdtempSync(join(tmpdir(), "slopsubs-browser-scope-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const browser = (config.lint?.extends ?? []).find((preset) =>
	preset.jsPlugins?.some((plugin) =>
		JSON.stringify(plugin).includes("browser"),
	),
);
const plugin = {
	name: "browser",
	specifier: fileURLToPath(import.meta.resolve("@navhur/oxlint-rules/browser")),
};

function reportCount(path: string) {
	const file = join(directory, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, "export const f = (a) => a.toSorted();");
	const result = runOxlint(directory, [plugin], {}, file, {
		overrides: browser?.overrides,
	});
	return reportedMessages(result).length;
}

it("reports toSorted in shipped code", () => {
	expect(reportCount("src/domain/planFit.ts")).toBe(1);
});

it.each(["src/domain/aa-test-pages.ts", "src/components/pinSteps.ts"])(
	"allows toSorted in the test-only %s",
	(path) => {
		expect(reportCount(path)).toBe(0);
	},
);
