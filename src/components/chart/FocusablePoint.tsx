import { cn } from "cn";
import type { ComponentProps } from "react";
import type { RovingItemProps } from "./rovingFocus";

type FocusablePointProps = Omit<ComponentProps<"g">, "role" | "tabIndex"> & {
	"aria-label": string;
	/** Its place in the chart's roving group, which sets its Tab stop. */
	roving: RovingItemProps;
};

/**
 * A chart point or label the keyboard can reach through its roving group;
 * callers draw it and pass its handlers, which run after the group's own.
 */
export function FocusablePoint({
	className,
	roving,
	onFocus,
	onKeyDown,
	...props
}: FocusablePointProps) {
	return (
		<g
			{...props}
			{...roving}
			role="button"
			tabIndex={roving.tabIndex}
			onFocus={(event) => {
				roving.onFocus();
				showAllOf(event.currentTarget);
				onFocus?.(event);
			}}
			onKeyDown={(event) => {
				roving.onKeyDown(event);
				if (!event.defaultPrevented) onKeyDown?.(event);
			}}
			className={cn("group cursor-pointer outline-none", className)}
		/>
	);
}

/** Scrolls to all of what the keyboard reaches. Firefox scrolls only to what is
 * wholly out of sight, and could leave a point's ring outside the window. The
 * scroll is to the ring or name inside, since older Firefox ignores it on an SVG
 * group. */
function showAllOf(item: SVGGElement) {
	if (!item.matches(":focus-visible")) return;
	const drawn = item.querySelector("circle, text") ?? item;
	drawn.scrollIntoView({ block: "nearest" });
}
