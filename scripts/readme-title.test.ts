import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";

it("opens the README with the site title", () => {
	const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
	const root = readFileSync(
		new URL("../src/routes/__root.tsx", import.meta.url),
		"utf8",
	);
	expect(readme.split("\n")[0]).toBe(
		root.match(/const TITLE = "([^"]+)";/)?.[1],
	);
});
