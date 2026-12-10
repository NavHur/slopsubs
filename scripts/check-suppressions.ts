// Fails when a lint or type-check suppression is missing from the allowlist.
// Run from the repository root: `vp run lint:policy`.

import { checkRepository } from "./lint/suppressions.ts";

const today = new Date().toISOString().slice(0, 10);
const problems = checkRepository(process.cwd(), today);
if (problems.length > 0) {
	console.error(problems.join("\n"));
	process.exitCode = 1;
}
