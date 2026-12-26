// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import * as Effect from "effect/Effect";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { type ChartExport, ChartExportError } from "#/lib/chart-export";
import { DownloadPngButton } from "./DownloadPngButton";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("DownloadPngButton", () => {
	it("is offered at phone widths too", () => {
		render(<DownloadPngButton onDownload={null} />);
		const button = screen.getByRole("button", { name: "Download PNG" });
		expect(button.className).not.toContain("hidden");
	});

	it("disables the button while the effect is running and restores it on success", async () => {
		const pending = Promise.withResolvers<void>();
		const exportChart = vi.fn<() => ChartExport>(() =>
			Effect.promise(() => pending.promise),
		);
		render(<DownloadPngButton onDownload={exportChart} />);
		fireEvent.click(screen.getByRole("button", { name: "Download PNG" }));
		const busy = screen.getByRole<HTMLButtonElement>("button", {
			name: "Exporting…",
		});
		expect(busy.disabled).toBe(true);
		fireEvent.click(busy);
		expect(exportChart).toHaveBeenCalledOnce();
		pending.resolve();
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Download PNG" }),
			).toBeDefined(),
		);
	});

	it("reports a typed export failure and permits another attempt", async () => {
		vi.stubGlobal("reportError", vi.fn());
		const exportChart = vi
			.fn<() => ChartExport>()
			.mockReturnValueOnce(
				Effect.fail(new ChartExportError({ message: "PNG encoding failed" })),
			)
			.mockReturnValueOnce(Effect.void);
		render(<DownloadPngButton onDownload={exportChart} />);
		fireEvent.click(screen.getByRole("button", { name: "Download PNG" }));
		const retry = await screen.findByRole<HTMLButtonElement>("button", {
			name: "Export failed",
		});
		expect(retry.disabled).toBe(false);
		fireEvent.click(retry);
		await screen.findByRole("button", { name: "Download PNG" });
		expect(exportChart).toHaveBeenCalledTimes(2);
	});
});
