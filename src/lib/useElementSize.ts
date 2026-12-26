import { useCallback, useState } from "react";

export type Size = { width: number; height: number };

const SSR_SIZE: Size = { width: 960, height: 620 };

/** Whether `size` was read off the page: before that, the stand-in is drawn. */
export function isMeasured(size: Size): boolean {
	return size !== SSR_SIZE;
}

/** Tracks an element's content box; renders at SSR_SIZE before mount. */
export function useElementSize() {
	const [size, setSize] = useState(SSR_SIZE);
	const ref = useCallback((node: HTMLElement | null) => {
		if (!node) return undefined;
		const observer = new ResizeObserver(([entry]) =>
			setSize({
				width: entry.contentRect.width,
				height: entry.contentRect.height,
			}),
		);
		// False positive: a React 19 ref callback's returned cleanup runs on detach.
		// react-doctor-disable-next-line react-doctor/effect-needs-cleanup
		observer.observe(node);
		return () => observer.disconnect();
	}, []);
	return [ref, size] as const;
}
