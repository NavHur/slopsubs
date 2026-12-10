import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect } from "vite-plus/test";

// oxlint is vite-plus's dependency; resolve it from there so the path holds
// whether or not the installer hoists it to the project root.
const fromVitePlus = createRequire(
	createRequire(import.meta.url).resolve("vite-plus/package.json"),
);
const oxlint = join(
	dirname(fromVitePlus.resolve("oxlint/package.json")),
	"bin/oxlint",
);

type Plugin = { name: string; specifier: string };

/** Lints `target` with the given plugins and rules; the config lands in `directory`. */
export function runOxlint(
	directory: string,
	plugins: Plugin[],
	rules: object,
	target: string,
	options: { settings?: object; plugins?: readonly string[] } = {},
) {
	const configFile = join(directory, "config.json");
	writeFileSync(
		configFile,
		JSON.stringify({
			categories: { correctness: "off" },
			jsPlugins: plugins,
			rules,
			...options,
		}),
	);
	const result = spawnSync(
		process.execPath,
		[oxlint, "--config", configFile, "--format=json", "--threads=1", target],
		{ encoding: "utf8" },
	);
	expect(result.error).toBeUndefined();
	expect(result.status, result.stderr).not.toBeNull();
	return result;
}
