// What the page-side functions of the browser scripts read and write.

interface Window {
	/** Largest paint and layout shift so far, for measure-paint. */
	paintStats?: { cls: number; lcp: number };
	/** Cumulative Layout Shift so far, for check-shared-links. */
	layoutShift?: number;
	/** What the page drew as text on its canvases, for complexity-smoke. */
	drawnText?: string[];
}

/** Set on `layout-shift` entries only. */
interface PerformanceEntry {
	readonly value?: number;
	readonly hadRecentInput?: boolean;
}
