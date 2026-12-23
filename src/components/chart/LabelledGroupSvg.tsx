import type { ComponentProps } from "react";

type LabelledGroupSvgProps = Omit<ComponentProps<"svg">, "role"> & {
	"aria-label": string;
};

/** A chart's SVG root, named as a group so the buttons inside stay reachable. */
export function LabelledGroupSvg(props: LabelledGroupSvgProps) {
	return <svg {...props} role="group" />;
}
