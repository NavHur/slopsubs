// Bun drops `libc` from bumped Linux binaries. Restore it from the package's
// entry in a reference lockfile (default: origin/main's), else from a -gnu/-musl
// name suffix. Without it, bun installs both glibc and musl builds on Linux.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const LOCKFILE = "bun.lock";
const DEFAULT_REFERENCE = "origin/main";
const LINUX_ENTRY_WITHOUT_LIBC =
	/^(\s+"([^"]+)": \[.*"os": "linux", "cpu": "[a-z0-9]+")( \},)/;
const ENTRY_LIBC = /^\s+"([^"]+)": \[.*"libc": "(glibc|musl)"/;
const LIBC_SUFFIX = /-(gnu|musl)$/;

type Libc = "glibc" | "musl";

function libcByPackage(reference: string): Map<string, Libc> {
	const known = new Map<string, Libc>();
	for (const line of reference.split("\n")) {
		const match = ENTRY_LIBC.exec(line);
		if (match) known.set(match[1], match[2] as Libc);
	}
	return known;
}

function libcFromSuffix(name: string): Libc | undefined {
	const suffix = LIBC_SUFFIX.exec(name)?.[1];
	if (suffix === undefined) return undefined;
	return suffix === "gnu" ? "glibc" : "musl";
}

export function restoreLibc(lockfile: string, reference = ""): string {
	const known = libcByPackage(reference);
	return lockfile
		.split("\n")
		.map((line) => {
			const match = LINUX_ENTRY_WITHOUT_LIBC.exec(line);
			if (!match) return line;
			const libc = known.get(match[2]) ?? libcFromSuffix(match[2]);
			if (libc === undefined) return line;
			return line.replace(LINUX_ENTRY_WITHOUT_LIBC, `$1, "libc": "${libc}"$3`);
		})
		.join("\n");
}

if (import.meta.main) {
	const ref = process.argv[2] ?? DEFAULT_REFERENCE;
	const reference = execFileSync("git", ["show", `${ref}:${LOCKFILE}`], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	writeFileSync(
		LOCKFILE,
		restoreLibc(readFileSync(LOCKFILE, "utf8"), reference),
	);
}
