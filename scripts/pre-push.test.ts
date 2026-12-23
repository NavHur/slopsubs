import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import hook from "../.vite-hooks/pre-push?raw";

const gitEnvVars = execFileSync("git", ["rev-parse", "--local-env-vars"], {
	encoding: "utf8",
})
	.trim()
	.split("\n");

let root: string;
let repo: string;

function isolatedEnv() {
	return Object.fromEntries(
		Object.entries(process.env).filter(
			([key]) => key !== "TSRS_FAST" && !gitEnvVars.includes(key),
		),
	);
}

function gitAt(cwd: string, ...args: string[]) {
	return execFileSync(
		"git",
		["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", ...args],
		{ cwd, encoding: "utf8", env: isolatedEnv() },
	).trim();
}

function git(...args: string[]) {
	return gitAt(repo, ...args);
}

function runHook() {
	const path = join(repo, "pre-push");
	writeFileSync(path, hook);
	return execFileSync("sh", [path], {
		cwd: repo,
		encoding: "utf8",
		env: {
			...isolatedEnv(),
			HOST_CHECK_ACTIVE: "1",
			PATH: `${repo}:${process.env.PATH}`,
		},
	});
}

function initRepo(path: string, name: string) {
	mkdirSync(path);
	gitAt(path, "init", "-q");
	gitAt(path, "config", "user.name", name);
	gitAt(path, "config", "user.email", "test@example.com");
	gitAt(path, "commit", "-q", "--allow-empty", "-m", "Base");
}

function initFixture() {
	initRepo(repo, "Test");
	const stub =
		'#!/bin/sh\nprintf "%s%s\\n" "$*" "${TSRS_FAST+ TSRS_FAST=$TSRS_FAST}"\n';
	writeFileSync(join(repo, "vp"), stub, { mode: 0o755 });
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "pre-push "));
	repo = join(root, "fixture");
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(root, { recursive: true, force: true });
});

it("checks affected tests for committed branch changes", () => {
	initFixture();
	const base = git("rev-parse", "HEAD");
	git("update-ref", "refs/remotes/origin/main", base);
	writeFileSync(join(repo, "source.ts"), "export const value = 1;\n");
	git("add", "source.ts");
	git("commit", "-q", "-m", "Branch change");
	expect(runHook()).toContain(`test run --changed ${base} --passWithNoTests\n`);
});

it("runs all tests when main is unavailable", () => {
	initFixture();
	expect(runHook()).toBe(
		"check TSRS_FAST=1\nrun lint:policy\nrun doctor\ntest run\n",
	);
});

/** A repository outside the fixture, with its own origin/main. */
function initExternal(path: string) {
	initRepo(path, "Original");
	const head = gitAt(path, "rev-parse", "HEAD");
	gitAt(path, "update-ref", "refs/remotes/origin/main", head);
	return head;
}

function commitFixtureChange() {
	git("commit", "-q", "--allow-empty", "-m", "Fixture change");
	const head = git("rev-parse", "HEAD");
	git("update-ref", "refs/remotes/origin/main", head);
	return head;
}

function expectUntouched(path: string, head: string) {
	expect(gitAt(path, "rev-parse", "HEAD")).toBe(head);
	expect(gitAt(path, "rev-parse", "refs/remotes/origin/main")).toBe(head);
	expect(gitAt(path, "config", "user.name")).toBe("Original");
}

it("isolates fixture commands and the hook from the caller's repository", () => {
	const external = join(root, "external");
	const head = initExternal(external);
	vi.stubEnv("GIT_DIR", join(external, ".git"));

	initFixture();
	expect(runHook()).toBe(
		"check TSRS_FAST=1\nrun lint:policy\nrun doctor\ntest run\n",
	);
	const fixtureHead = commitFixtureChange();
	expect(runHook()).toContain(
		`test run --changed ${fixtureHead} --passWithNoTests\n`,
	);
	expectUntouched(external, head);
});
