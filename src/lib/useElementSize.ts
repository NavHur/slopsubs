import { useCallback, useState } from "react";

export type Size = { width: number; height: number };

const SSR_SIZE: Size = { width: 960, height: 620 };

/** Whether `size` was read off the page: before that, the stand-in is drawn. */
export function isMeasured(size: Size): boolean {
	return size !== SSR_SIZE;
}

/** Tracks the box of an element without padding or border; renders at SSR_SIZE
 * before mount. The first paint after it already has the element's own size. */
export function useElementSize() {
	const [size, setSize] = useState(SSR_SIZE);
	const ref = useCallback((node: HTMLElement | null) => {
		if (!node) return undefined;
		return watchSize(node, (box) => setSize((last) => nextSize(last, box)));
	}, []);
	return [ref, size] as const;
}

/** Reports the element's box now and whenever it changes, until the returned
 * function runs. */
function watchSize(node: HTMLElement, report: (box: Size) => void) {
	const box = node.getBoundingClientRect();
	// An element that isn't laid out has no box yet; the observer will tell.
	if (box.width > 0) report(box);
	const observer = new ResizeObserver(([entry]) => report(entry.contentRect));
	observer.observe(node);
	return () => observer.disconnect();
}

/** `last` again when it was measured and nothing changed, so nothing redraws. */
function nextSize(last: Size, { width, height }: Size): Size {
	const same = last.width === width && last.height === height;
	return same && isMeasured(last) ? last : { width, height };
}
