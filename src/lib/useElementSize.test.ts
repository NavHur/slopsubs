// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { isMeasured, useElementSize } from "./useElementSize";

afterEach(cleanup);

/** The size the hook gives an element as it mounts, before any observer runs. */
function sizeAtMount(width: number, height: number) {
	const { result } = renderHook(useElementSize);
	const node = document.createElement("div");
	vi.spyOn(node, "getBoundingClientRect").mockReturnValue(
		new DOMRect(0, 0, width, height),
	);
	act(() => {
		result.current[0](node);
	});
	return result.current[1];
}

it("has the element's own size by the first paint", () => {
	expect(sizeAtMount(358, 420)).toEqual({ width: 358, height: 420 });
});

it("counts an element of the stand-in's size as measured", () => {
	expect(isMeasured(sizeAtMount(960, 620))).toBe(true);
});

it("keeps the stand-in while the element isn't laid out", () => {
	expect(isMeasured(sizeAtMount(0, 0))).toBe(false);
});
