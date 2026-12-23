import { cn } from "cn";
import * as Effect from "effect/Effect";
import { useState } from "react";
import type { ChartExport } from "#/lib/chart-export";
import { HEADER_BUTTON } from "./headerButton";
import { HeaderIcon } from "./HeaderIcon";

type ExportStatus = "idle" | "busy" | "failed";

const STATUS_TEXT = {
	idle: "Download PNG",
	busy: "Exporting…",
	failed: "Export failed",
} satisfies Record<ExportStatus, string>;

export function DownloadPngButton({
	onDownload,
}: {
	/** Exports the chart; null when there is nothing to export, which disables
	 * the button. */
	onDownload: (() => ChartExport) | null;
}) {
	const [status, setStatus] = useState<ExportStatus>("idle");
	function download(exportChart: () => ChartExport) {
		setStatus("busy");
		Effect.runFork(
			Effect.suspend(exportChart).pipe(
				Effect.matchCauseEffect({
					onSuccess: () => Effect.sync(() => setStatus("idle")),
					onFailure: (cause) =>
						Effect.sync(() => {
							reportError(new Error("Chart export failed", { cause }));
							setStatus("failed");
						}),
				}),
			),
		);
	}
	return (
		<button
			type="button"
			disabled={!onDownload || status === "busy"}
			onClick={onDownload ? () => download(onDownload) : undefined}
			className={cn(HEADER_BUTTON, "grid-flow-col gap-2 px-2 text-13md")}
		>
			<HeaderIcon>
				<path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
			</HeaderIcon>
			<span aria-live="polite">{STATUS_TEXT[status]}</span>
		</button>
	);
}
