import { execFile, type ExecFileException, spawn } from "node:child_process";
import { Context, Data, Effect, Layer, Predicate } from "effect";

export class CommandError extends Data.TaggedError("CommandError")<{
	command: string;
	cause: unknown;
}> {
	override get message() {
		return `${this.command}: ${String(this.cause)}`;
	}
}

type CapturedOptions = {
	cwd?: URL;
	maxBuffer?: number;
	acceptedExitCodes?: readonly number[];
};
type CommandExit = { status: number; signal: NodeJS.Signals | null };

function acceptedExit(
	cause: ExecFileException | null,
	codes: readonly number[],
) {
	return (
		cause === null ||
		(Predicate.isNumber(cause.code) && codes.includes(cause.code))
	);
}

export class Commands extends Context.Service<
	Commands,
	{
		readonly capture: (
			command: string,
			args: readonly string[],
			options: CapturedOptions,
		) => Effect.Effect<string, CommandError>;
		readonly inherit: (
			command: string,
			args: readonly string[],
		) => Effect.Effect<CommandExit, CommandError>;
	}
>()("slopsubs/Commands") {
	/** Node validates startup arguments (cwd, args) synchronously and throws;
	 * those throws are failures like the emitted ones. */
	static readonly layer = Layer.succeed(this, {
		capture: (command, args, { acceptedExitCodes = [], ...options }) =>
			Effect.callback((resume, signal) => {
				try {
					execFile(
						command,
						args,
						{ ...options, signal, encoding: "utf8" },
						(cause, stdout) => {
							resume(
								acceptedExit(cause, acceptedExitCodes)
									? Effect.succeed(stdout)
									: Effect.fail(new CommandError({ command, cause })),
							);
						},
					);
				} catch (cause) {
					resume(Effect.fail(new CommandError({ command, cause })));
				}
			}),
		inherit: (command, args) =>
			Effect.callback((resume, signal) => {
				try {
					const child = spawn(command, args, { stdio: "inherit", signal });
					child.once("error", (cause) =>
						resume(Effect.fail(new CommandError({ command, cause }))),
					);
					child.once("exit", (status, exitSignal) =>
						resume(Effect.succeed({ status: status ?? 1, signal: exitSignal })),
					);
				} catch (cause) {
					resume(Effect.fail(new CommandError({ command, cause })));
				}
			}),
	});
}
