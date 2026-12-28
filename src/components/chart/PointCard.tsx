import { cn } from "cn";
import {
	type CSSProperties,
	type ReactNode,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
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

/** What a card docks in, and what it keeps clear of there. */
export type Dock = {
	/** Where the point it never covers is drawn. */
	at: Point;
	/** Where the points are that it covers only when no plot corner clears them,
	 * the most important first. */
	avoid: readonly Point[];
	/** The plot area inside the axes and label column; the card docks in its corners. */
	plot: Rect;
	/** The chart's size; the card stays inside it when it can. */
	bounds: Box;
};

const DOCKED_CLASS =
	"pointer-events-none absolute z-10 max-w-[calc(100%-16px)] border-3 border-fg bg-bg px-3.5 pt-2 pb-3";
const UNDER_PLOT_CLASS = "mt-3 scroll-mb-4 border-y-3 border-fg pt-1 pb-3";

/**
 * The frame of a point's card: docked in a corner of the plot, where pointer
 * events pass through to any points it covers, or without a `dock` under the
 * plot. It is one element either way, so a focus inside it outlasts a window
 * that changes size.
 */
export function PointCard({
	dock,
	compares,
	children,
}: {
	dock: Dock | null;
	/** Two points' figures side by side take a wider card. */
	compares: boolean;
	children: ReactNode;
}) {
	const [ref, box] = useBorderBox<HTMLDivElement>();
	return (
		<div
			ref={ref}
			data-point-card={dock ? "docked" : "under"}
			className={cn(
				"text-16md leading-[1.45]",
				dock ? DOCKED_CLASS : UNDER_PLOT_CLASS,
				dock && (compares ? "w-[34rem]" : "w-76"),
			)}
			style={dock ? dockedStyle(dock, box) : undefined}
		>
			{children}
		</div>
	);
}

/** Hidden for the one layout before its size is known. */
function dockedStyle(
	{ at, avoid, plot, bounds }: Dock,
	box: Box | null,
): CSSProperties {
	if (!box) return { left: 0, top: 0, visibility: "hidden" };
	return tooltipPlacement({ anchor: at, avoid, tooltip: box, plot, bounds });
}
