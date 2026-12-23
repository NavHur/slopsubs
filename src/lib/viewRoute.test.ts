import { afterEach, expect, it, vi } from "vite-plus/test";
import { NO_LINKED_PINS } from "./view";
import { pinLink } from "./viewRoute";

afterEach(() => vi.unstubAllGlobals());

it("reports the cause of a failed pin navigation", async () => {
	const cause = new Error("Navigation failed");
	const report = vi.fn<(error: Error) => void>();
	vi.stubGlobal("reportError", report);
	const update = vi.fn<() => Promise<void>>().mockRejectedValue(cause);
	pinLink("cost-vs-score", NO_LINKED_PINS, update).onChange({
		pinned: "point",
		held: null,
	});
	await vi.waitFor(() => expect(report).toHaveBeenCalledWith(cause));
});
