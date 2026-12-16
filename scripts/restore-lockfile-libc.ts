// Bun drops libc on upgrades, causing both Linux builds to install.
import { Effect, Schema } from "effect";
import { decodeArgument } from "./effects/arguments.ts";
import { Commands } from "./effects/commands.ts";
import { TextFiles } from "./effects/files.ts";

const LOCKFILE = "bun.lock";
const DEFAULT_REFERENCE = "origin/main";
const LINUX_ENTRY_WITHOUT_LIBC =
	/^(\s+"([^"]+)": \[.*"os": "linux", "cpu": "[a-z0-9]+")( \},)/;
const ENTRY_LIBC = /^\s+"([^"]+)": \[.*"libc": "(glibc|musl)"/;
const LIBC_NAMES = { glibc: "glibc", musl: "musl" } as const;
const LOCKFILE_MAX_BYTES = 64 * 1024 * 1024;
const LIBC_SUFFIX = /-(gnu|musl)$/;

type Libc = keyof typeof LIBC_NAMES;

function libcByPackage(reference: string): Map<string, Libc> {
	const known = new Map<string, Libc>();
	for (const line of reference.split("\n")) {
		const match = ENTRY_LIBC.exec(line);
		if (match) known.set(match[1], LIBC_NAMES[match[2] as Libc]);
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

const GitReference = Schema.String.check(Schema.isPattern(/^[^-\s:][^\s:]*$/));

if (import.meta.main) {
	const args = process.argv.slice(2);
	await Effect.runPromise(
		Effect.gen(function* () {
			const ref = yield* decodeArgument(
				GitReference,
				args.length > 1 ? undefined : (args[0] ?? DEFAULT_REFERENCE),
				"Expected at most one Git reference without a leading '-', spaces or ':'",
			);
			const commands = yield* Commands;
			const files = yield* TextFiles;
			const reference = yield* commands.capture(
				"git",
				["show", `${ref}:${LOCKFILE}`],
				{ maxBuffer: LOCKFILE_MAX_BYTES },
			);
			const lockfile = yield* files.read(LOCKFILE);
			yield* files.write(LOCKFILE, restoreLibc(lockfile, reference));
		}).pipe(Effect.provide([Commands.layer, TextFiles.layer])),
	);
}
