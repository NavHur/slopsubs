import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { restoreLibc } from "./restore-lockfile-libc";

function line(name: string, extra = "") {
	return `    "${name}": ["${name}@1.0.0", "", { "os": "linux", "cpu": "x64"${extra} }, "sha512-x"],`;
}

test("adds libc from an exact gnu/musl suffix and leaves other lines alone", () => {
	const input = [
		line("@oxfmt/binding-linux-x64-gnu"),
		line("@oxfmt/binding-linux-x64-musl"),
		line("@oxfmt/binding-linux-arm-musleabihf"),
		line("@oxlint/binding-linux-x64-gnu", `, "libc": "glibc"`),
	].join("\n");
	const out = restoreLibc(input).split("\n");
	expect(out[0]).toContain(`"cpu": "x64", "libc": "glibc" }`);
	expect(out[1]).toContain(`"libc": "musl" }`);
	expect(out[2]).toBe(input.split("\n")[2]);
	expect(out[3]).toBe(input.split("\n")[3]);
});

test("copies libc from the reference lockfile when the name has no suffix", () => {
	const reference = line("@img/sharp-linuxmusl-x64", `, "libc": "musl"`);
	const input = [
		line("@img/sharp-linuxmusl-x64"),
		line("@esbuild/linux-x64"),
	].join("\n");
	const out = restoreLibc(input, reference).split("\n");
	expect(out[0]).toContain(`"cpu": "x64", "libc": "musl" }`);
	expect(out[1]).toBe(line("@esbuild/linux-x64"));
});

const NAME = "@img/sharp-linuxmusl-x64";

function commitBothLibcs(git: (...args: string[]) => void, path: string) {
	git("init", "-q");
	for (const libc of ["musl", "glibc"]) {
		writeFileSync(path, line(NAME, `, "libc": "${libc}"`));
		git("add", "bun.lock");
		git("commit", "-qm", libc);
	}
	git("update-ref", "refs/remotes/origin/main", "HEAD~1");
}

/** Runs the CLI against a fresh lockfile, in a repository whose origin/main
 * locks musl and whose HEAD locks glibc. */
function lockfileRepository(cwd: string) {
	const env = { PATH: process.env.PATH, HOME: cwd };
	const path = join(cwd, "bun.lock");
	commitBothLibcs((...args) => {
		execFileSync(
			"git",
			["-c", "user.name=test", "-c", "user.email=test@example.org", ...args],
			{ cwd, env },
		);
	}, path);
	const script = join(import.meta.dirname, "restore-lockfile-libc.ts");
	return (...args: string[]) => {
		writeFileSync(path, line(NAME));
		const options = { cwd, env, encoding: "utf8" } as const;
		const { status, stderr } = spawnSync("bun", [script, ...args], options);
		const lockfile = readFileSync(path, "utf8");
		return { status, stderr, lockfile };
	};
}

function restoredTo(libc: string) {
	return { status: 0, lockfile: line(NAME, `, "libc": "${libc}"`) };
}

test("the CLI restores from origin/main or the requested ref and rejects invalid arguments before writing", ({
	onTestFinished,
}) => {
	const cwd = mkdtempSync(join(tmpdir(), "restore-libc-"));
	onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
	const restore = lockfileRepository(cwd);
	expect(restore()).toMatchObject(restoredTo("musl"));
	expect(restore("HEAD")).toMatchObject(restoredTo("glibc"));
	for (const args of [[""], ["HEAD", "extra"]]) {
		const { status, stderr, lockfile } = restore(...args);
		expect({ status, lockfile }).toEqual({ status: 1, lockfile: line(NAME) });
		expect(stderr).toContain("Expected at most one");
	}
});
