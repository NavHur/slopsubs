import { cn } from "cn";
import type { ComponentProps } from "react";

type FocusablePointProps = Omit<ComponentProps<"g">, "role" | "tabIndex"> & {
	"aria-label": string;
};

/** A chart point or label the keyboard can reach; callers draw it and pass its handlers. */
export function FocusablePoint({ className, ...props }: FocusablePointProps) {
	return (
		<g
			{...props}
			// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SVG has no native button; the point takes focus to expose its details or toggle its model
			role="button"
			tabIndex={0}
			className={cn("group cursor-pointer outline-none", className)}
		/>
	);
}
