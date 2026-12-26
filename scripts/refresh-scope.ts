// What a data refresh may change: the generated data files and nothing else
// (docs/agents/data-refresh.md, first rule).

/** A file directly in src/data with a .json extension. */
const REFRESH_FILE = /^src\/data\/[^/]+\.json$/;

/** The changed paths a refresh may not touch, in the order given. */
export function outsideRefreshScope(paths: readonly string[]): string[] {
	return paths.filter((path) => !REFRESH_FILE.test(path));
}
