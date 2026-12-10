import { cn } from "cn";
import type { ComponentProps } from "react";

type FocusablePointProps = Omit<ComponentProps<"g">, "role" | "tabIndex"> & {
	"aria-label": string;
};

/**
 * A chart point or label the keyboard can reach. SVG has no native button, so
 * the group takes the button role and focus; children draw it, and the caller
 * passes its handlers.
 */
export function FocusablePoint({ className, ...props }: FocusablePointProps) {
	return (
		<g
			// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SVG has no native button; the point takes focus to expose its details or toggle its model
			role="button"
			tabIndex={0}
			{...props}
			className={cn("group cursor-pointer outline-none", className)}
		/>
	);
}
