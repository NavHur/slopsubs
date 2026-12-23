import { cn } from "cn";
import * as Effect from "effect/Effect";
import { type ReactNode, useEffect, useState } from "react";
import { shareLink } from "#/lib/shareLink";
import { HEADER_BUTTON } from "./headerButton";
import { HeaderIcon } from "./HeaderIcon";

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
			className={cn(HEADER_BUTTON, "grid-flow-col gap-2 px-2 text-13md")}
		>
			<HeaderIcon>
				<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
				<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
			</HeaderIcon>
			<span aria-live="polite">{LINK_STATUS_TEXT[status]}</span>
		</button>
	);
}
