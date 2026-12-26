import * as Effect from "effect/Effect";
import { type ReactNode, useEffect, useState } from "react";
import { shareLink } from "#/lib/shareLink";

type LinkStatus = "idle" | "copied" | "failed";

/** How long "Link copied" shows before the label returns. */
const COPIED_MS = 2000;

/** Touch screens open the share sheet instead of copying, so say Share. */
const LINK_STATUS_TEXT = {
	idle: (
		<>
			<span className="pointer-coarse:hidden">Copy link</span>
			<span className="hidden pointer-coarse:inline">Share link</span>
		</>
	),
	copied: "Link copied",
	failed: "Copy failed",
} satisfies Record<LinkStatus, ReactNode>;

/** Shares the link, then reports how it went. */
function runShare(url: string, report: (status: LinkStatus) => void) {
	Effect.runFork(
		Effect.suspend(() => shareLink(url)).pipe(
			Effect.matchCauseEffect({
				onSuccess: (outcome) =>
					Effect.sync(() => report(outcome === "copied" ? "copied" : "idle")),
				onFailure: (cause) =>
					Effect.sync(() => {
						reportError(new Error("Copying the link failed", { cause }));
						report("failed");
					}),
			}),
		),
	);
}

/**
 * Copies a link, or on touch screens shares it through the system sheet.
 * Its label says "Link copied" for a moment, or that the copy failed until
 * the next press.
 */
export function CopyLinkButton({
	link,
}: {
	/** The link to copy, read when pressed. */
	link: () => string;
}) {
	const [status, setStatus] = useState<LinkStatus>("idle");
	useEffect(() => {
		if (status !== "copied") return undefined;
		const timer = setTimeout(() => setStatus("idle"), COPIED_MS);
		return () => clearTimeout(timer);
	}, [status]);
	return (
		<button
			type="button"
			onClick={() => runShare(link(), setStatus)}
			className="action min-h-11"
		>
			<span aria-live="polite">{LINK_STATUS_TEXT[status]}</span>
		</button>
	);
}
