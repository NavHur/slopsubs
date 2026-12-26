// What a data refresh may change: the generated data files and nothing else
// (docs/agents/data-refresh.md, first rule).

import { GENERATED_FILES } from "../src/domain/generated-files.ts";

export const REFRESH_FILES: readonly string[] = Object.values(
	GENERATED_FILES,
).map((file) => `src/data/${file}`);

/** The changed paths a refresh may not touch, in the order given. */
export function outsideRefreshScope(paths: readonly string[]): string[] {
	return paths.filter((path) => !REFRESH_FILES.includes(path));
}
