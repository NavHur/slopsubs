import { cn } from "cn";
import {
	type CSSProperties,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import type { Plan } from "#/domain/model";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { FitInputs } from "#/lib/fit";
import { formatCount } from "#/lib/format";
import { markedPrice } from "#/lib/verdictCopy";
import { formatAmount } from "#/lib/weekCopy";
import {
	amountAt,
	labelRoom,
	positionOf,
	priceStrip,
	steppedAmount,
	type StripScale,
	type StripSegment,
	stripTicks,
} from "#/lib/weekStrip";

/** How far a key moves the handle, in hundredths of the strip. */
const KEY_STEPS = new Map([
	["ArrowRight", 1],
	["ArrowUp", 1],
	["ArrowLeft", -1],
	["ArrowDown", -1],
	["PageUp", 10],
	["PageDown", -10],
]);

/** A scale to keep while the handle is dragged. The strip's own follows the
 * amount past either end, so it would run away from the pointer. */
function useHeldScale() {
	const [held, setHeld] = useState<StripScale | null>(null);
	useEffect(() => {
		if (!held) return undefined;
		function release() {
			setHeld(null);
		}
		addEventListener("pointerup", release);
		addEventListener("pointercancel", release);
		return () => {
			removeEventListener("pointerup", release);
			removeEventListener("pointercancel", release);
		};
	}, [held]);
	return { held, hold: setHeld };
}

/**
 * The amount's handle, on a strip of what covers each size of week for the
 * least money. Dragging it past a plan's end moves the answer to the next.
 */
export function PriceStrip({
	result,
	inputs,
	benchmarkName,
	onAmount,
}: {
	result: Ranked;
	inputs: FitInputs;
	benchmarkName: string;
	onAmount: (amount: number) => void;
}) {
	const { amount, unit } = inputs;
	const { held, hold } = useHeldScale();
	const { scale, segments } = priceStrip(result, amount, held);
	const handle = positionOf(scale, amount);
	function onKeyDown(event: KeyboardEvent) {
		const steps = KEY_STEPS.get(event.key);
		if (steps === undefined) return;
		event.preventDefault();
		onAmount(steppedAmount(scale, inputs, steps));
	}
	return (
		<div className="wrap">
			<div className="relative h-(--strip-h)">
				<StripTrack segments={segments} handle={handle} />
				<input
					type="range"
					min={0}
					max={100}
					step="any"
					value={handle}
					aria-label="How much work is in the week"
					aria-valuetext={`${formatAmount(inputs, amount, benchmarkName)} a week`}
					onChange={(event) =>
						onAmount(amountAt(scale, Number(event.target.value), unit))
					}
					onKeyDown={onKeyDown}
					onPointerDown={() => hold(scale)}
					className="strip-range"
				/>
			</div>
			<Ticks scale={scale} unit={unit} />
		</div>
	);
}

/** The strip when the week has no price: hollow, since nothing covers it. */
export function EmptyStrip() {
	return (
		<div aria-hidden="true" className="wrap pb-9">
			<div className="h-(--strip-h) border-2 border-fg" />
		</div>
	);
}

function StripTrack({
	segments,
	handle,
}: {
	segments: readonly StripSegment[];
	handle: number;
}) {
	return (
		<div aria-hidden="true" className="absolute inset-0 border-2 border-fg">
			{/* The first lies on top, so each run draws only where it ends. */}
			{[...segments].reverse().map((segment) => (
				<Run key={segment.from} segment={segment} />
			))}
			{segments.map((segment) => (
				<RunLabel key={segment.from} segment={segment} handle={handle} />
			))}
		</div>
	);
}

/** A run of the strip, solid where the budget pays for what covers it and lime
 * where that covers this week. Over the budget it is hollow. Like a plan's
 * name, it ends in a slant where that is an estimated cap. */
function Run({
	segment: { covers, to, estimated, current, overBudget },
}: {
	segment: StripSegment;
}) {
	if (covers === "none") return null;
	const style: CSSProperties & Record<"--to", string> = { "--to": `${to}%` };
	return (
		<span
			data-current={(current && !overBudget) || undefined}
			data-over={overBudget || undefined}
			data-estimated={estimated || undefined}
			className="strip-run"
			style={style}
		/>
	);
}

/** What covers a run, over it. The answer names this week's in full, unless
 * nothing covers it or the run is hollow. */
function RunLabel({
	segment,
	handle,
}: {
	segment: StripSegment;
	handle: number;
}) {
	const { covers, current, overBudget } = segment;
	if (current && covers !== "none" && !overBudget) return null;
	const { from, to, side } = labelRoom(segment, handle);
	return (
		<span
			className="@container absolute inset-y-0"
			style={{ left: `${from}%`, width: `${to - from}%` }}
		>
			<RunWords beside={current}>
				{covers === "none" ? (
					<NoPlan side={side} beside={current} />
				) : (
					<PlanAndPrice plan={covers} />
				)}
			</RunWords>
		</span>
	);
}

/** Says so at one end of a run, clear of the handle that may be beside it. */
function NoPlan({ side, beside }: { side: "start" | "end"; beside: boolean }) {
	return (
		<span
			className={cn(beside ? "px-2.5" : "pr-1.5", side === "end" && "ml-auto")}
		>
			No plan
		</span>
	);
}

/** Words laid from the last one back, on lines as tall as the strip, so one
 * that doesn't fit whole wraps out of sight. */
function RunWords({
	beside,
	children,
}: {
	/** Whether the handle is in the run. */
	beside: boolean;
	children: ReactNode;
}) {
	return (
		<span
			className={cn(
				"flex h-full flex-row-reverse flex-wrap justify-end gap-x-2 overflow-hidden px-1.5 text-15md leading-[calc(var(--strip-h)-4px)] font-black whitespace-nowrap *:h-full before:-ml-2 before:h-full @min-[9rem]:px-3",
				beside && "px-2.5",
			)}
		>
			{children}
		</span>
	);
}

function PlanAndPrice({ plan }: { plan: Plan | null }) {
	if (!plan)
		return (
			<>
				<span className="@max-[9rem]:hidden">Pay per token</span>
				<span className="@min-[9rem]:hidden">API</span>
			</>
		);
	return (
		<>
			{/* As wide as the price, then as wide as there is room for. */}
			<span className="max-w-max grow basis-[min-content] overflow-hidden font-bold whitespace-normal">
				{markedPrice(plan)}
				<wbr />
				<span className="whitespace-nowrap">/mo</span>
			</span>
			<span className="font-stretch-80%">{plan.label}</span>
		</>
	);
}

type TicksProps = { scale: StripScale; unit: FitInputs["unit"] };

/** The powers of ten under the strip, each moved back by its own place along
 * it, so the ones at the ends stay inside. */
function Ticks({ scale, unit }: TicksProps) {
	const [first, ...rest] = stripTicks(scale);
	const sign = unit === "apiUsd" ? "$" : "";
	return (
		<div
			aria-hidden="true"
			className="relative mt-2.5 h-6.5 text-13md leading-5 font-bold"
		>
			<FirstTick next={positionOf(scale, rest[0])}>
				{sign}
				{formatCount(first)}
			</FirstTick>
			{rest.map((tick) => (
				<span key={tick} className="absolute" style={tickPlace(scale, tick)}>
					{sign}
					{formatCount(tick)}
				</span>
			))}
		</div>
	);
}

/** The tick that says what they all count, in the words that clear the `next`
 * one. Where none do, they wrap out of sight. */
function FirstTick({ next, children }: { next: number; children: ReactNode }) {
	return (
		<span
			className="@container absolute left-0 h-5 overflow-hidden"
			style={{ width: `calc(${next}% - 1.1em)` }}
		>
			{children}
			<wbr />
			<span className="whitespace-nowrap @max-[7rem]:hidden"> a week</span>
			<span className="whitespace-nowrap @min-[7rem]:hidden">/wk</span>
		</span>
	);
}

function tickPlace(scale: StripScale, tick: number): CSSProperties {
	const place = `${positionOf(scale, tick)}%`;
	return { left: place, translate: `-${place}` };
}
