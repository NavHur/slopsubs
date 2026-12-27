import { type ReactNode, useId, useState } from "react";
import type { Recommendation } from "#/domain/recommend";
import type { WeekAnswer } from "#/lib/weekCopy";
import { AmountSlider } from "./AmountSlider";
import { AnswerBox } from "./AnswerBox";
import type { useWeek } from "./useWeek";
import { WeekModels } from "./WeekModels";
import { WeekWords } from "./WeekWords";

/** The words that change the week, in the answer's box or on the red alone,
 * over the open list of its models. */
export function WeekEditor({
	week: { inputs, unit, change, measureIn },
	answer,
	result,
	benchmarkName,
}: {
	week: ReturnType<typeof useWeek>;
	/** Null where the page has no one answer. */
	answer: WeekAnswer | null;
	result: Recommendation;
	benchmarkName: string;
}) {
	const [picking, setPicking] = useState(false);
	const listId = useId();
	const words = (
		<WeekWords
			inputs={inputs}
			unit={unit}
			onChange={change}
			onUnitChange={measureIn}
			list={{ open: picking, listId, onPress: () => setPicking(!picking) }}
		>
			{result.kind === "ranked" && (
				<AmountSlider
					result={result}
					inputs={inputs}
					benchmarkName={benchmarkName}
					onAmount={(amount) => change({ amount })}
				/>
			)}
		</WeekWords>
	);
	return (
		<div className="wrap">
			{answer ? (
				<AnswerBox answer={answer}>{words}</AnswerBox>
			) : (
				<WeekBand>{words}</WeekBand>
			)}
			{picking && <WeekModels id={listId} inputs={inputs} onChange={change} />}
		</div>
	);
}

/** The week out of its box. */
function WeekBand({ children }: { children: ReactNode }) {
	return (
		<div className="week border-(length:--edge) border-fg px-3 pt-3 pb-1.5 md:px-6 md:pt-4 md:pb-4">
			{children}
		</div>
	);
}
