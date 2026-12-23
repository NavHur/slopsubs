import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { readJsonFile, TextFiles } from "./files.ts";

const RecordCount = Schema.Struct({ count: Schema.Int });
function run<A, E>(effect: Effect.Effect<A, E, TextFiles>) {
	return Effect.runPromise(Effect.provide(effect, TextFiles.layer));
}

function write(path: string, text: string) {
	return run(Effect.flatMap(TextFiles, (files) => files.write(path, text)));
}

function read(path: string) {
	return run(readJsonFile(RecordCount, path));
}

async function expectInvalid(path: string, text: string) {
	await write(path, text);
	await expect(read(path)).rejects.toMatchObject({
		_tag: "InvalidJsonFile",
		path,
	});
}

describe("reading generated JSON", () => {
	it("distinguishes missing files, malformed JSON and invalid rows", async () => {
		const dir = await mkdtemp(join(tmpdir(), "slopsubs-json-"));
		const path = join(dir, "counts.json");
		try {
			await expect(read(path)).rejects.toMatchObject({
				_tag: "FileReadError",
				path,
			});
			await expectInvalid(path, "{");
			await expectInvalid(path, '{"count": 2.5}');
			await write(path, '{"count": 2}');
			await expect(read(path)).resolves.toEqual({ count: 2 });
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
