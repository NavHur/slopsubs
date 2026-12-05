import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vite-plus/test";

const hook = new URL("../.vite-hooks/pre-push", import.meta.url).pathname;
let repo: string;

function git(...args: string[]) {
	return execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
		cwd: repo,
		encoding: "utf8",
	}).trim();
}

function runHook() {
	return execFileSync("sh", [hook], {
		cwd: repo,
		encoding: "utf8",
		env: {
			...process.env,
			HOST_CHECK_ACTIVE: "1",
			PATH: repo + ":" + process.env.PATH,
		},
	});
}

beforeEach(() => {
	repo = mkdtempSync(join(tmpdir(), "pre-push-"));
	git("init", "-q");
	git("config", "user.name", "Test");
	git("config", "user.email", "test@example.com");
	git("commit", "-q", "--allow-empty", "-m", "Base");
	writeFileSync(join(repo, "vp"), '#!/bin/sh\nprintf "%s\\n" "$*"\n', {
		mode: 0o755,
	});
});

afterEach(() => {
	rmSync(repo, { recursive: true, force: true });
});

it("checks affected tests for committed branch changes", () => {
	const base = git("rev-parse", "HEAD");
	git("update-ref", "refs/remotes/origin/main", base);
	writeFileSync(join(repo, "source.ts"), "export const value = 1;\n");
	git("add", "source.ts");
	git("commit", "-q", "-m", "Branch change");
	expect(runHook()).toContain(`test run --changed ${base} --passWithNoTests\n`);
});

it("runs all tests when main is unavailable", () => {
	expect(runHook()).toBe("check\nrun doctor\ntest run\n");
});
