import * as Effect from "effect/Effect";
import { useState } from "react";
import type { ChartExport } from "#/lib/chart-export";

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
	const busy = status === "busy";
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
			disabled={!onDownload}
			// Disabling it would drop the focus it was just pressed with.
			aria-disabled={busy || undefined}
			onClick={onDownload && !busy ? () => download(onDownload) : undefined}
			className="action min-h-11"
		>
			<span aria-live="polite">{STATUS_TEXT[status]}</span>
		</button>
	);
}
