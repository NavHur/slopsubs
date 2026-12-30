import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import workflow from "../.github/workflows/deploy.yml?raw";
import script from "./deploy-current.sh?raw";

/** The job's condition, whose operators mean the same in JavaScript. */
function jobRuns(event_name: string, ref: string, deleted?: boolean) {
	const condition = /^ {4}if: \$\{\{(.+)\}\}$/m.exec(workflow)?.[1];
	if (!condition) throw new Error("deploy.yml has no job condition");
	const github = { event_name, ref, event: { deleted } };
	return Boolean(runInNewContext(condition, { github }));
}

it("deploys a push to release and a manual run on release or main", () => {
	expect(jobRuns("push", "refs/heads/release", false)).toBe(true);
	expect(jobRuns("workflow_dispatch", "refs/heads/release")).toBe(true);
	expect(jobRuns("workflow_dispatch", "refs/heads/main")).toBe(true);
	expect(jobRuns("workflow_dispatch", "refs/heads/feature")).toBe(false);
});

it("does not deploy when release is deleted", () => {
	// GitHub documents the default branch for a deletion's ref, so cover both.
	expect(jobRuns("push", "refs/heads/release", true)).toBe(false);
	expect(jobRuns("push", "refs/heads/main", true)).toBe(false);
	expect(jobRuns("push", "refs/heads/main", false)).toBe(false);
});

let root: string;

const gitEnvVars = execFileSync("git", ["rev-parse", "--local-env-vars"], {
	encoding: "utf8",
})
	.trim()
	.split("\n");

function env() {
	return Object.fromEntries(
		Object.entries(process.env).filter(([key]) => !gitEnvVars.includes(key)),
	);
}

function git(...args: string[]) {
	const config = [
		"core.hooksPath=/dev/null",
		"commit.gpgSign=false",
		"user.name=Test",
		"user.email=test@example.com",
	].flatMap((entry) => ["-c", entry]);
	return execFileSync("git", [...config, ...args], {
		cwd: root,
		encoding: "utf8",
		env: env(),
	}).trim();
}

function commit() {
	git("commit", "-q", "--allow-empty", "-m", "Change");
	return git("rev-parse", "HEAD");
}

/** Runs the deploy script for `sha` and returns whether it published. */
function publishes(sha: string) {
	const published = join(root, "published");
	rmSync(published, { force: true });
	execFileSync("bash", [join(root, "deploy.sh")], {
		cwd: root,
		env: {
			...env(),
			GITHUB_REF: "refs/heads/release",
			GITHUB_SHA: sha,
			PATH: `${root}:${process.env.PATH}`,
		},
	});
	return existsSync(published);
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "deploy "));
	git("init", "-q");
	git("remote", "add", "origin", root);
	writeFileSync(join(root, "deploy.sh"), script);
	writeFileSync(join(root, "vp"), "#!/bin/sh\n: > published\n", {
		mode: 0o755,
	});
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

it("publishes only the commit at the branch's tip", () => {
	const old = commit();
	git("branch", "release");
	expect(publishes(old)).toBe(true);

	const newer = commit();
	git("branch", "-f", "release");
	expect(publishes(old)).toBe(false);
	expect(publishes(newer)).toBe(true);

	git("branch", "-D", "release");
	expect(publishes(newer)).toBe(false);
});
