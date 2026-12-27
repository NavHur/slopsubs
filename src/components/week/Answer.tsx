import type { PlanVerdict } from "#/lib/verdictCopy";
import type { WeekAnswer } from "#/lib/weekCopy";
import { PlanDetails, PlanPromotions } from "./PlanDetails";
import { PlanName } from "./PlanName";
import { WeekDays } from "./WeekDays";

/**
 * The answer, on the page's one dark band: the plan's name across the week, as
 * far as its cap lasts, and the sentence it begins.
 */
export function Answer({ answer, any }: { answer: WeekAnswer; any: boolean }) {
	const { note, verdict } = answer;
	return (
		<section aria-labelledby={TITLE_ID} className="band">
			<div className="wrap pt-3 pb-5 sm:pt-3.5 sm:pb-6">
				<WeekDays className="mb-3" />
				<AnswerTitle answer={answer} />
				{note && (
					<p className="mt-2 text-15md text-muted sm:text-16md">{note}</p>
				)}
				{verdict && <AnswerGrounds verdict={verdict} any={any} />}
			</div>
		</section>
	);
}

const TITLE_ID = "week-answer";

/** The name, drawn, and the rest of the sentence under it. */
function AnswerTitle({ answer }: { answer: WeekAnswer }) {
	const { name, weeks, sentence, verdict } = answer;
	const drawn = { name, weeks, estimated: verdict?.basis === "estimated" };
	return (
		<h1
			id={TITLE_ID}
			className="text-20md leading-snug max-[22.5rem]:text-18md sm:text-28md"
		>
			<span className="sr-only">{name} </span>
			<PlanName {...drawn} span={8} className="max-sm:hidden" />
			<PlanName {...drawn} span={6.2} className="sm:hidden" />
			<span className="mt-1 block text-balance">
				{sentence.lead}
				<Stressed words={sentence.stressed} />
				{sentence.tail}
			</span>
		</h1>
	);
}

/** A price and its "a month" may part where a line can't hold both. */
function Stressed({ words }: { words: string }) {
	const [price, period] = words.split(/ (?=a month$)/);
	return (
		<strong>
			<span className="whitespace-nowrap">{price}</span>
			{period && (
				<>
					{" "}
					<span className="whitespace-nowrap">{period}</span>
				</>
			)}
		</strong>
	);
}

/** The promotions the answer counts, and how its cap was worked out. */
function AnswerGrounds({
	verdict,
	any,
}: {
	verdict: PlanVerdict;
	any: boolean;
}) {
	return (
		<div className="mt-1 text-15md text-muted">
			<PlanPromotions verdict={verdict} className="max-w-[110ch]" />
			<details className="mt-1">
				<summary className="min-h-6 cursor-pointer font-bold">
					What this {verdict.basis} cap rests on
				</summary>
				<PlanDetails verdict={verdict} any={any} className="mt-1.5" />
			</details>
		</div>
	);
}
