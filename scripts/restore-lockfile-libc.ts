// Bun drops `libc` from bumped Linux binaries; restore it from the -gnu/-musl name suffix.
import { readFileSync, writeFileSync } from "node:fs";

const LOCKFILE = "bun.lock";
const MISSING_LIBC =
	/^(\s+"[^"]*-linux-[^"]*-(gnu|musl)[a-z0-9]*": \[.*\{ "os": "linux", "cpu": "[a-z0-9]+")( \},)/;

export function restoreLibc(lockfile: string): string {
	return lockfile
		.split("\n")
		.map((line) => {
			const match = MISSING_LIBC.exec(line);
			if (!match) return line;
			const libc = match[2] === "gnu" ? "glibc" : "musl";
			return line.replace(MISSING_LIBC, `$1, "libc": "${libc}"$3`);
		})
		.join("\n");
}

if (import.meta.main) {
	writeFileSync(LOCKFILE, restoreLibc(readFileSync(LOCKFILE, "utf8")));
}
