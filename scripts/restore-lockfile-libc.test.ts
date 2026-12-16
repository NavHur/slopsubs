import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { restoreLibc } from "./restore-lockfile-libc";

const line = (name: string, extra = "") =>
	`    "${name}": ["${name}@1.0.0", "", { "os": "linux", "cpu": "x64"${extra} }, "sha512-x"],`;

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

test("CLI restores from origin/main or the requested ref and rejects invalid arguments before writing", ({
	onTestFinished,
}) => {
	const cwd = mkdtempSync(join(tmpdir(), "restore-libc-"));
	onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
	const env = { PATH: process.env.PATH, HOME: cwd };
	const git = (...args: string[]) =>
		execFileSync(
			"git",
			["-c", "user.name=test", "-c", "user.email=test@example.org", ...args],
			{ cwd, env },
		);
	const path = join(cwd, "bun.lock");
	const script = join(import.meta.dirname, "restore-lockfile-libc.ts");
	const run = (...args: string[]) =>
		spawnSync("bun", [script, ...args], { cwd, env, encoding: "utf8" });
	git("init", "-q");
	const name = "@img/sharp-linuxmusl-x64";
	for (const libc of ["musl", "glibc"]) {
		writeFileSync(path, line(name, `, "libc": "${libc}"`));
		git("add", "bun.lock");
		git("commit", "-qm", libc);
	}
	git("update-ref", "refs/remotes/origin/main", "HEAD~1");
	for (const [args, libc] of [
		[[], "musl"],
		[["HEAD"], "glibc"],
	] as const) {
		writeFileSync(path, line(name));
		const result = run(...args);
		expect(result.status, result.stderr).toBe(0);
		expect(readFileSync(path, "utf8")).toBe(line(name, `, "libc": "${libc}"`));
	}
	writeFileSync(path, line(name));
	for (const args of [[""], ["HEAD", "extra"]]) {
		const result = run(...args);
		expect(result.status).toBe(1);
		expect(result.stderr).toContain("Expected at most one");
		expect(readFileSync(path, "utf8")).toBe(line(name));
	}
});
