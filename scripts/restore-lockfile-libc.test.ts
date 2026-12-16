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
