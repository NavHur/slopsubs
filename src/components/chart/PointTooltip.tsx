import { cn } from "cn";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Box, Point, Rect } from "./rects";
import { tooltipPlacement } from "./tooltipPlacement";

/**
 * The element's border box, or null before its first layout. Measured after
 * every render, before paint, so new contents never show at the old spot.
 */
function useBorderBox<T extends HTMLElement>() {
	const ref = useRef<T>(null);
	const [box, setBox] = useState<Box | null>(null);
	// oxlint-disable-next-line react-hooks/exhaustive-deps -- runs after every render on purpose; the size check stops the loop
	useLayoutEffect(() => {
		const node = ref.current;
		if (!node) return;
		const { offsetWidth: width, offsetHeight: height } = node;
		if (box?.width !== width || box?.height !== height) {
			setBox({ width, height });
		}
	});
	return [ref, box] as const;
}

/**
 * A point's card, docked in a corner of `plot`. It never covers the point (nor
 * the one it is compared with when a plot corner allows), and pointer events
 * pass through to any points it covers.
 */
export function PointTooltip({
	at,
	avoid,
	plot,
	bounds,
	children,
}: {
	/** Where its point is drawn. */
	at: Point;
	/** Where the pinned point it is compared with is drawn, if there is one:
	 * their figures side by side take a wider card. */
	avoid: Point | null;
	/** The plot area inside the axes and label column; the card docks in its corners. */
	plot: Rect;
	/** The chart's size; the tooltip stays inside it when it can. */
	bounds: Box;
	children: ReactNode;
}) {
	const [ref, box] = useBorderBox<HTMLDivElement>();
	// Hidden for the one layout before its size is known.
	const placement =
		box && tooltipPlacement({ anchor: at, avoid, tooltip: box, plot, bounds });
	return (
		<div
			ref={ref}
			data-point-card=""
			className={cn(
				"pointer-events-none absolute z-10 max-w-[calc(100%-16px)] border-2 border-fg bg-bg px-3.5 pt-2 pb-3 text-14md leading-[1.45]",
				avoid ? "w-[34rem]" : "w-76",
			)}
			style={placement ?? { left: 0, top: 0, visibility: "hidden" }}
		>
			{children}
		</div>
	);
}
