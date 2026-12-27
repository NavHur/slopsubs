import { cn } from "cn";
import {
	type CSSProperties,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { FitInputs } from "#/lib/fit";
import { formatCount } from "#/lib/format";
import { formatAmount } from "#/lib/weekCopy";
import {
	amountAt,
	labelSide,
	positionOf,
	priceStrip,
	steppedAmount,
	type StripScale,
	type StripSegment,
	stripTicks,
} from "#/lib/weekStrip";
import { StripWords } from "./StripWords";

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
	const style: CSSProperties & Record<"--at", number> = {
		"--at": handle / 100,
	};
	return (
		<div
			aria-hidden="true"
			className="absolute inset-0 border-2 border-fg"
			style={style}
		>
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
	const { covers, from, to, current, overBudget } = segment;
	if (current && covers !== "none" && !overBudget) return null;
	const side = labelSide(segment, handle);
	const style: CSSProperties & Record<"--from" | "--to", string> = {
		"--from": `${from}%`,
		"--to": `${to}%`,
	};
	return (
		<span data-side={side} className="strip-words @container" style={style}>
			<StripWords covers={covers} side={side} />
		</span>
	);
}

type TicksProps = { scale: StripScale; unit: FitInputs["unit"] };

/** The powers of ten under the strip, each moved back by its own place along
 * it, so the ones at the ends stay inside. */
function Ticks({ scale, unit }: TicksProps) {
	const [first, ...rest] = stripTicks(scale);
	const sign = unit === "apiUsd" ? "$" : "";
	const firstLabel = `${sign}${formatCount(first)}`;
	// On a phone, a long first value takes the places of the ticks beside it.
	const room = first < 1 ? phoneRoom(firstLabel) : 0;
	const phoneNext = rest.find((tick) => positionOf(scale, tick) >= room);
	return (
		<div
			aria-hidden="true"
			className="relative mt-2.5 h-6.5 text-13md leading-5 font-bold"
		>
			<FirstTick
				next={positionOf(scale, rest[0])}
				phoneNext={positionOf(scale, phoneNext ?? scale.max)}
			>
				{firstLabel}
			</FirstTick>
			{rest.map((tick) => (
				<span
					key={tick}
					className={cn(
						"absolute",
						positionOf(scale, tick) < room && "max-sm:hidden",
					)}
					style={tickPlace(scale, tick)}
				>
					{sign}
					{formatCount(tick)}
				</span>
			))}
		</div>
	);
}

/** The strip on the narrowest phone, a tick's letter and the gap after one. */
const PHONE_STRIP_PX = 288;
const TICK_LETTER_PX = 9;
const TICK_GAP_PX = 14;

/** The percent of a phone's strip that a first value and "/wk" take. */
function phoneRoom(value: string): number {
	const width = (value.length + "/wk".length) * TICK_LETTER_PX + TICK_GAP_PX;
	return (100 * width) / PHONE_STRIP_PX;
}

/** The tick that says what they all count, in the words that clear the `next`
 * one shown. Where none do, they wrap out of sight. */
function FirstTick({
	next,
	phoneNext,
	children,
}: {
	next: number;
	phoneNext: number;
	children: ReactNode;
}) {
	const places: CSSProperties & Record<"--next" | "--phone-next", string> = {
		"--next": `${next}%`,
		"--phone-next": `${phoneNext}%`,
	};
	return (
		<span
			className="@container absolute left-0 h-5 w-[calc(var(--phone-next)-1.1em)] overflow-hidden sm:w-[calc(var(--next)-1.1em)]"
			style={places}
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
