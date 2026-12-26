import { execFileSync, spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import workflow from "../.github/workflows/verify.yml?raw";
import { outsideRefreshScope } from "./refresh-scope.ts";

const cli = fileURLToPath(new URL("./check-refresh-scope.ts", import.meta.url));

describe("outsideRefreshScope", () => {
	it("allows the generated data files", () => {
		expect(
			outsideRefreshScope([
				"src/data/aa-evals.json",
				"src/data/benchmarks.json",
				"src/data/chart-benchmarks.json",
				"src/data/frontiercode.json",
				"src/data/plans.json",
			]),
		).toEqual([]);
	});

	it("names code, workflow and docs changes", () => {
		expect(
			outsideRefreshScope([
				"src/data/plans.json",
				".github/workflows/verify.yml",
				"src/domain/aa-eval-index.ts",
				"docs/agents/data-refresh.md",
				"package.json",
			]),
		).toEqual([
			".github/workflows/verify.yml",
			"src/domain/aa-eval-index.ts",
			"docs/agents/data-refresh.md",
			"package.json",
		]);
	});

	it("names the hand-measured samples", () => {
		expect(outsideRefreshScope(["src/data/samples.json"])).toEqual([
			"src/data/samples.json",
		]);
	});

	it("names non-JSON files and nested paths under src/data", () => {
		expect(
			outsideRefreshScope([
				"src/data/data.test.ts",
				"src/data/index.ts",
				"src/data/nested/plans.json",
			]),
		).toEqual([
			"src/data/data.test.ts",
			"src/data/index.ts",
			"src/data/nested/plans.json",
		]);
	});
});

// A hook's GIT_DIR would otherwise point these commands at the caller's repository.
const gitEnvVars = execFileSync("git", ["rev-parse", "--local-env-vars"], {
	encoding: "utf8",
})
	.trim()
	.split("\n");
const env = Object.fromEntries(
	Object.entries(process.env).filter(([key]) => !gitEnvVars.includes(key)),
);
let repo: string;

function git(...args: string[]) {
	return execFileSync(
		"git",
		["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", ...args],
		{ cwd: repo, encoding: "utf8", env },
	).trim();
}

function commit() {
	git("add", "-A");
	git("commit", "-q", "--allow-empty", "-m", "Change");
	return git("rev-parse", "HEAD");
}

function initRepo() {
	repo = mkdtempSync(join(tmpdir(), "refresh-scope-"));
	git("init", "-q");
	git("config", "user.name", "Test");
	git("config", "user.email", "test@example.com");
}

function removeRepo() {
	rmSync(repo, { recursive: true, force: true });
}

function checkScope(...args: string[]) {
	return spawnSync(process.execPath, [cli, ...args], {
		cwd: repo,
		encoding: "utf8",
		env,
	});
}

describe("check-refresh-scope.ts", () => {
	beforeEach(initRepo);
	afterEach(removeRepo);

	it("names the old path of a file moved into src/data", () => {
		writeFileSync(join(repo, "code.ts"), "export const value = 1;\n");
		const base = commit();
		mkdirSync(join(repo, "src/data"), { recursive: true });
		renameSync(join(repo, "code.ts"), join(repo, "src/data/code.json"));
		const result = checkScope(base, commit());
		expect(result.status).toBe(1);
		expect(result.stderr).toContain("code.ts");
	});

	it("rejects an extra argument", () => {
		const head = commit();
		const result = checkScope(head, head, "extra");
		expect(result.status).toBe(1);
		expect(result.stderr).toContain("Usage: check-refresh-scope.ts");
	});
});

/** The workflow step that decides whether setup runs: its env and shell script. */
function detectStep() {
	const step = workflow
		.split("- name: Detect code changes")[1]
		.split("\n\n")[0];
	const [stepEnv, script] = step.split("run: |\n");
	return { stepEnv, script };
}

describe("Verify's code change detection", () => {
	beforeEach(initRepo);
	afterEach(removeRepo);

	// The cases below set HEAD_REF themselves, so only this sees the workflow's wiring.
	it("passes the pull request's branch to the script as HEAD_REF", () => {
		expect(detectStep().stepEnv).toContain(
			"HEAD_REF: ${{ github.head_ref }}\n",
		);
	});

	it.each([
		["data-refresh/main", "code=true\n"],
		["pedro/1-docs", "code=false\n"],
	])("for a docs-only pull request from %s writes %s", (branch, output) => {
		const base = commit();
		writeFileSync(join(repo, "README.md"), "Docs\n");
		const head = commit();
		const file = join(repo, "output");
		execFileSync("bash", ["-e", "-c", detectStep().script], {
			cwd: repo,
			env: {
				...env,
				EVENT: "pull_request",
				BASE: base,
				HEAD: head,
				HEAD_REF: branch,
				GITHUB_OUTPUT: file,
			},
		});
		expect(readFileSync(file, "utf8")).toBe(output);
	});
});
