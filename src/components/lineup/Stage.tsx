import type { CSSProperties, Ref } from "react";
import type { Heights } from "#/lib/lineup";

/** A plan's box at its size with the week in it, or over it when the box is too
 * small, and its name where no edge crosses it. The words under it say the
 * same. */
export function Stage({
	name,
	heights: { box, week, name: place },
	isEstimated,
	ref,
}: {
	name: string;
	heights: Heights;
	/** Whether the box's size is only an estimate. */
	isEstimated: boolean;
	/** The name, which takes the focus when what had it is gone. */
	ref?: Ref<HTMLHeadingElement>;
}) {
	const style: CSSProperties & Record<"--box" | "--week", number> = {
		"--box": box,
		"--week": week,
	};
	return (
		<div
			className="stage"
			data-boxed={box > 0 || undefined}
			data-estimated={isEstimated || undefined}
			data-name={place}
			style={style}
		>
			{box > 0 && <span aria-hidden="true" className="stage-box" />}
			{week > 0 && <span aria-hidden="true" className="stage-week" />}
			<h2 ref={ref} tabIndex={-1} className="stage-name display">
				{name}
			</h2>
		</div>
	);
}
