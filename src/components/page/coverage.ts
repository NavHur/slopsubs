import { leaderboards } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { requireValue } from "#/lib/requireValue";
import type { Coverage } from "../FamilyList";

function coverageOf(id: BenchmarkId): Coverage {
	return {
		benchmarkName: BENCHMARK_VIEWS[id].tabLabel,
		scored: new Set(leaderboards[id].models.map((m) => m.family)),
	};
}

// Built once per leaderboard, not per render or row.
const COVERAGE = new Map(BENCHMARK_IDS.map((id) => [id, coverageOf(id)]));

export function benchmarkCoverage(id: BenchmarkId): Coverage {
	return requireValue(COVERAGE.get(id), `coverage of ${id}`);
}
