import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import type { downloadChartPng } from "./exportPng";

export class ChartExportError extends Data.TaggedError("ChartExportError")<{
	message: string;
	cause?: unknown;
}> {}

export function exportOperation<A>(
	message: string,
	operation: () => Promise<A>,
) {
	return Effect.tryPromise({
		try: operation,
		catch: (cause) => new ChartExportError({ message, cause }),
	});
}

/** What a chart's PNG holds: the chart, its key, its title and its file name. */
export type ChartPng = Parameters<typeof downloadChartPng>[0];

/** Load the rasterizer only when the visitor asks for a PNG. */
export function exportChartPng(input: ChartPng) {
	return exportOperation(
		"Cannot load chart exporter",
		() => import("./exportPng"),
	).pipe(Effect.flatMap((module) => module.downloadChartPng(input)));
}

export type ChartExport = ReturnType<typeof exportChartPng>;
