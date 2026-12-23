// Prints the profiler's per-pass figures.

import { Console, Effect } from "effect";
import type { ProbeStats } from "./page-probe.ts";

function totalRenders(probe: ProbeStats) {
	return Object.values(probe.renders).reduce((sum, n) => sum + n, 0);
}

/** Figures a pass adds to the probe's counts. */
type PassFigures = {
	steps?: number;
	sectionChanges?: number;
	hovered?: number;
};

export const summarize = Effect.fnUntraced(function* (
	name: string,
	probe: ProbeStats,
	extra: PassFigures = {},
) {
	const top = Object.entries(probe.renders)
		.toSorted((a, b) => b[1] - a[1])
		.slice(0, 8)
		.map(([component, n]) => `${component} ${n}`)
		.join(", ");
	yield* Console.log(`\n${name}`, {
		...extra,
		commits: probe.commits,
		renders: totalRenders(probe),
		scrollEvents: probe.scrollEvents,
		rectReads: probe.rectReads,
		styleReads: probe.styleReads,
	});
	yield* Console.log(`  most rendered: ${top || "none"}`);
});
