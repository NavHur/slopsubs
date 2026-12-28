import {
	type CSSProperties,
	type KeyboardEvent,
	useEffect,
	useState,
} from "react";
import type { Recommendation } from "#/domain/recommend";
import type { FitInputs } from "#/lib/fit";
import { formatWeek } from "#/lib/weekCopy";
import {
	amountAt,
	positionOf,
	type SliderScale,
	steppedAmount,
	weekSlider,
} from "#/lib/weekSlider";
import { useTouchHold } from "./useTouchHold";

/** How far a key moves the thumb, in hundredths of the slider. */
const KEY_STEPS = new Map([
	["ArrowRight", 1],
	["ArrowUp", 1],
	["ArrowLeft", -1],
	["ArrowDown", -1],
	["PageUp", 10],
	["PageDown", -10],
]);

/** A scale to keep while the thumb is dragged. The slider's own follows the
 * amount past either end, so it would run away from the pointer. */
function useHeldScale() {
	const [held, setHeld] = useState<SliderScale | null>(null);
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

/** What the slider goes by for a week without a price: no plan's size. */
const NOTHING_SIZED = { reaches: [], apiUsdPerMonth: 0 };

/** How much work is in the week, with a mark wherever the answer changes. */
export function AmountSlider({
	result,
	inputs,
	benchmarkName,
	onAmount,
}: {
	result: Recommendation;
	inputs: FitInputs;
	benchmarkName: string;
	onAmount: (amount: number) => void;
}) {
	const { amount, unit } = inputs;
	const { held, hold } = useHeldScale();
	const { scale, changes } = weekSlider(
		result.kind === "ranked" ? result : NOTHING_SIZED,
		amount,
		held,
	);
	const touch = useTouchHold((place) => onAmount(amountAt(scale, place, unit)));
	function onKeyDown(event: KeyboardEvent) {
		const steps = KEY_STEPS.get(event.key);
		if (steps === undefined) return;
		event.preventDefault();
		onAmount(steppedAmount(scale, inputs, steps));
	}
	return (
		<div className="relative">
			<Changes places={changes} />
			<input
				type="range"
				min={0}
				max={100}
				step="any"
				value={positionOf(scale, amount)}
				aria-label="How much work is in the week"
				aria-valuetext={formatWeek(inputs, benchmarkName)}
				onChange={(event) => touch.pick(Number(event.target.value))}
				onKeyDown={onKeyDown}
				onPointerDownCapture={() => hold(scale)}
				{...touch.handlers}
				className="amount-range relative"
			/>
		</div>
	);
}

/** Where another plan becomes the answer, in percent along the slider. */
function Changes({ places }: { places: readonly number[] }) {
	return places.map((place) => {
		const style: CSSProperties & Record<"--at", number> = {
			"--at": place / 100,
		};
		return (
			<span
				key={place}
				aria-hidden="true"
				className="amount-tick"
				style={style}
			/>
		);
	});
}
