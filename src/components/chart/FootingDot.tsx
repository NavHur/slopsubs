import { cn } from "cn";

/**
 * What a figure rests on, which its dot's fill shows: a plan's published or
 * measured cap solid, an estimated cap half filled, and an API price hollow,
 * as every chart draws API markers.
 */
export type Footing = "plan" | "estimated" | "api";

const FOOTING_LABEL: Record<Footing, string> = {
	plan: "Published or measured cap",
	estimated: "Estimated cap",
	api: "API price",
};

const STROKE_WIDTH = 1.5;

/** The left half of the disc at (cx, cy): top to bottom, counterclockwise. */
function leftHalf(cx: number, cy: number, r: number): string {
	return `M${cx} ${cy - r}A${r} ${r} 0 0 0 ${cx} ${cy + r}Z`;
}

/**
 * A dot filled to show its footing, over the page background so a line
 * beneath it stays hidden. `className` styles its outline.
 */
export function FootingDot({
	footing,
	cx,
	cy,
	r,
	color,
	className,
}: {
	footing: Footing;
	cx: number;
	cy: number;
	r: number;
	color: string;
	className?: string;
}) {
	if (footing !== "estimated") {
		return (
			<circle
				cx={cx}
				cy={cy}
				r={r}
				fill={footing === "plan" ? color : "var(--bg)"}
				stroke={color}
				strokeWidth={STROKE_WIDTH}
				className={className}
			/>
		);
	}
	return (
		<>
			<circle cx={cx} cy={cy} r={r} fill="var(--bg)" />
			<path d={leftHalf(cx, cy, r)} fill={color} />
			<circle
				cx={cx}
				cy={cy}
				r={r}
				fill="none"
				stroke={color}
				strokeWidth={STROKE_WIDTH}
				className={className}
			/>
		</>
	);
}

/** Size of a key's dot, a little larger than the charts' so its half reads. */
const KEY_DOT_PX = 10;

/** The dot for one footing, sized for text, with nothing beside it. */
export function FootingMark({ footing }: { footing: Footing }) {
	const middle = KEY_DOT_PX / 2;
	return (
		<svg
			aria-hidden="true"
			width={KEY_DOT_PX}
			height={KEY_DOT_PX}
			className="shrink-0"
		>
			<FootingDot
				footing={footing}
				cx={middle}
				cy={middle}
				r={middle - STROKE_WIDTH / 2}
				color="currentColor"
			/>
		</svg>
	);
}

/** Tells apart the dots of each footing a chart draws. */
export function FootingKey({
	footings,
	className,
}: {
	footings: readonly Footing[];
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-wrap items-center gap-x-4 text-[12px] text-muted",
				className,
			)}
		>
			{footings.map((footing) => (
				<span key={footing} className="flex items-center gap-1.5">
					<FootingMark footing={footing} />
					{FOOTING_LABEL[footing]}
				</span>
			))}
		</div>
	);
}
