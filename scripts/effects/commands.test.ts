import { Effect, Exit, Option } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { type CommandError, Commands } from "./commands.ts";

function run<A, E>(effect: Effect.Effect<A, E, Commands>) {
	return Effect.runPromise(effect.pipe(Effect.provide(Commands.layer)));
}

function captureExit(status: number) {
	return run(
		Effect.flatMap(Commands, (commands) =>
			commands.capture(
				process.execPath,
				["-e", `process.stdout.write("result"); process.exit(${status})`],
				{ acceptedExitCodes: [1] },
			),
		),
	);
}

// A Die has no error, so this finds only a typed failure.
async function failureOf<A>(effect: Effect.Effect<A, CommandError, Commands>) {
	return Option.getOrUndefined(
		Exit.findErrorOption(
			await Effect.runPromiseExit(effect.pipe(Effect.provide(Commands.layer))),
		),
	);
}

describe("command service", () => {
	it("captures stdout without a shell", async () => {
		await expect(
			run(
				Effect.flatMap(Commands, (commands) =>
					commands.capture(
						process.execPath,
						["-e", "process.stdout.write(process.argv[1])", "a b"],
						{},
					),
				),
			),
		).resolves.toBe("a b");
	});

	it("accepts a caller-specified nonzero exit code, but not other failures", async () => {
		await expect(captureExit(1)).resolves.toBe("result");
		await expect(captureExit(2)).rejects.toMatchObject({
			_tag: "CommandError",
			cause: { code: 2 },
		});
	});
});

describe("command failures", () => {
	it("preserves a failed command's cause", async () => {
		await expect(
			run(
				Effect.flatMap(Commands, (commands) =>
					commands.capture(process.execPath, ["-e", "process.exit(7)"], {}),
				),
			),
		).rejects.toMatchObject({ _tag: "CommandError", cause: { code: 7 } });
	});

	it("fails with CommandError when Node rejects the startup arguments", async () => {
		await expect(
			failureOf(
				Effect.flatMap(Commands, (commands) =>
					commands.capture(process.execPath, [], {
						cwd: new URL("https://example.invalid/"),
					}),
				),
			),
		).resolves.toMatchObject({ _tag: "CommandError" });
		await expect(
			failureOf(
				Effect.flatMap(Commands, (commands) =>
					commands.inherit(process.execPath, ["a\0b"]),
				),
			),
		).resolves.toMatchObject({ _tag: "CommandError" });
	});

	it("reports an inherited command's exit status", async () => {
		await expect(
			run(
				Effect.flatMap(Commands, (commands) =>
					commands.inherit(process.execPath, ["-e", "process.exit(7)"]),
				),
			),
		).resolves.toEqual({ status: 7, signal: null });
	});
});
