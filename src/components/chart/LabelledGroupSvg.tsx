import type { ComponentProps } from "react";

type LabelledGroupSvgProps = Omit<ComponentProps<"svg">, "role"> & {
	"aria-label": string;
};

/** A chart's SVG root, named as a group so the buttons inside stay reachable. */
export function LabelledGroupSvg(props: LabelledGroupSvgProps) {
	return (
		<svg
			// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an SVG root cannot be a fieldset; role=img would hide the buttons inside
			role="group"
			{...props}
		/>
	);
}
