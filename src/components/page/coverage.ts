import { leaderboards } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import type { FamilyId } from "#/domain/model";
import { isPlottable } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { requireValue } from "#/lib/requireValue";
import type { Coverage } from "../FamilyList";

function coverageOf(id: BenchmarkId): Coverage {
	const scored = new Map<FamilyId, "plottable" | "uncosted">(
		leaderboards[id].models
			.filter((m) => m.score !== null)
			.map((m) => [m.family, "uncosted"]),
	);
	for (const { family } of leaderboards[id].models.filter(isPlottable)) {
		scored.set(family, "plottable");
	}
	return { benchmarkName: BENCHMARK_VIEWS[id].tabLabel, scored };
}

// Built once per leaderboard, not per render or row.
const COVERAGE = new Map(BENCHMARK_IDS.map((id) => [id, coverageOf(id)]));

export function benchmarkCoverage(id: BenchmarkId): Coverage {
	return requireValue(COVERAGE.get(id), `coverage of ${id}`);
}
