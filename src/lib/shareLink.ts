import * as Data from "effect/Data";
import * as Effect from "effect/Effect";

export class LinkShareError extends Data.TaggedError("LinkShareError")<{
	message: string;
	cause?: unknown;
}> {}

/** What became of a link: copied, handed to the share sheet, or the sheet
 * dismissed. */
export type LinkShared = "copied" | "shared" | "dismissed";

/** Touch screens share through the system sheet, where one exists. */
function hasShareSheet() {
	return "share" in navigator && matchMedia("(pointer: coarse)").matches;
}

/** Closing the sheet without picking a target rejects with an AbortError. */
function isDismissal(cause: unknown) {
	return cause instanceof DOMException && cause.name === "AbortError";
}

function copyLink(url: string): Effect.Effect<"copied", LinkShareError> {
	if (!("clipboard" in navigator)) {
		return Effect.fail(
			new LinkShareError({ message: "The clipboard is unavailable" }),
		);
	}
	return Effect.tryPromise({
		try: () => navigator.clipboard.writeText(url),
		catch: (cause) =>
			new LinkShareError({ message: "Copying the link failed", cause }),
	}).pipe(Effect.as("copied" as const));
}

/**
 * Shares `url` through the system share sheet on touch screens, falling
 * back to the clipboard where there is no sheet or it fails; elsewhere,
 * copies it.
 */
export function shareLink(
	url: string,
): Effect.Effect<LinkShared, LinkShareError> {
	if (!hasShareSheet()) return copyLink(url);
	return Effect.tryPromise({
		try: () => navigator.share({ url }),
		catch: (cause) => cause,
	}).pipe(
		Effect.as<LinkShared>("shared"),
		Effect.catch((cause) =>
			isDismissal(cause) ? Effect.succeed("dismissed" as const) : copyLink(url),
		),
	);
}
