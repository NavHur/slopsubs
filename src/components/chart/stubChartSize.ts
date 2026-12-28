import { vi } from "vite-plus/test";
import type { Size } from "#/lib/useElementSize";

/**
 * Sizes every observed chart as `size` reads when it mounts, and again when the
 * window resizes, standing in for the layout a test document never does.
 */
export function stubChartSize(size: Size) {
	class SizedObserver implements ResizeObserver {
		readonly #report: ResizeObserverCallback;
		readonly #observing = new AbortController();
		constructor(report: ResizeObserverCallback) {
			this.#report = report;
		}
		observe(target: Element) {
			const { signal } = this.#observing;
			this.#measure(target);
			window.addEventListener("resize", () => this.#measure(target), {
				signal,
			});
		}
		#measure(target: Element) {
			const contentRect = new DOMRectReadOnly(0, 0, size.width, size.height);
			const entry = {
				target,
				contentRect,
				borderBoxSize: [],
				contentBoxSize: [],
				devicePixelContentBoxSize: [],
			};
			this.#report([entry], this);
		}
		unobserve = vi.fn<() => void>();
		disconnect() {
			this.#observing.abort();
		}
	}
	vi.stubGlobal("ResizeObserver", SizedObserver);
}
