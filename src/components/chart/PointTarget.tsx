import { use } from "react";
import { cornerPx, px } from "./geometry";
import { nearestArea, PlottedPoints } from "./nearestArea";

/**
 * What takes a press for a point: the touch-sized area round its marker that is
 * nearer to it than to any other point. A ring shows round the marker while the
 * point is pinned or has the keyboard's focus.
 */
export function PointTarget({
	id,
	x,
	y,
}: {
	id: string;
	x: number;
	y: number;
}) {
	const points = use(PlottedPoints);
	return (
		<>
			{points && (
				<polygon
					points={nearestArea({ id, x, y }, points)
						.map((corner) => `${cornerPx(corner.x)},${cornerPx(corner.y)}`)
						.join(" ")}
					fill="transparent"
					className="pointer-events-auto"
				/>
			)}
			<circle
				cx={px(x)}
				cy={px(y)}
				r={12}
				fill="none"
				strokeWidth={2}
				className="group-focus-visible:stroke-fg group-aria-pressed:stroke-fg"
			/>
		</>
	);
}
