import type { CSSProperties, ReactNode } from "react";
import { displayEms } from "#/lib/typeWidths";
import { type PlanVerdict, SIZE_LABEL } from "#/lib/verdictCopy";
import type { AnswerPrice, WeekAnswer } from "#/lib/weekCopy";
import type { MeasuredWeek } from "#/lib/weekUnit";
import { PlanDetails, PlanPromotions } from "./PlanDetails";
import { WeekHelp } from "./WeekHelp";

type PlankProps = {
	week: MeasuredWeek;
	answer: WeekAnswer;
	/** The words about what the visitor pays. */
	children: ReactNode;
};

/** The shelf that the answer's box stands on, with its price on a label and
 * how the week fits. */
export function AnswerPlank(props: PlankProps) {
	const { price } = props.answer;
	return (
		<div className="band border-t-(length:--plank) border-ink">
			<div className="wrap lg:flex lg:gap-x-10">
				{price && <PriceLabel price={price} />}
				<AnswerWords {...props} />
			</div>
		</div>
	);
}

function AnswerWords({
	week,
	answer: { sentence, note, verdict },
	children,
}: PlankProps) {
	return (
		<div className="flex max-w-[92ch] flex-col gap-y-2.5 pt-4 pb-6 text-18md leading-[1.35] lg:pt-5">
			<p className="text-24md leading-[1.15] font-bold text-balance sm:text-28md lg:text-32md">
				{sentence}
			</p>
			<WeekHelp week={week} />
			{children}
			{verdict && <PlanPromotions verdict={verdict} />}
			{note && <p>{note}</p>}
			{verdict && <SizeDetails verdict={verdict} any={week.inputs.any} />}
		</div>
	);
}

/** A price's dollars, its two cents, and the star that may follow them. An
 * amount with more decimals isn't split: raised, they would read as cents. */
const PRICE = /^(\$[\d,]+)(?:\.(\d\d))?(\*?)$/;

function PriceLabel({
	price: { amount, period, rate },
}: {
	price: AnswerPrice;
}) {
	return (
		<p className="label price-label">
			<Price amount={amount} />
			<span className="max-w-[18ch] text-18md leading-[1.2] lg:max-w-[27ch] lg:text-20md">
				{period}
				{rate && ", or "}
				{rate && <b>{rate.cost}</b>}
				{rate && ` for each ${rate.each} if you fill it`}
			</span>
		</p>
	);
}

/** The price as large as a label takes it, its cents small and raised. */
function Price({ amount }: { amount: string }) {
	const [, dollars = amount, cents = "", star = ""] = PRICE.exec(amount) ?? [];
	const raised = cents + star;
	const style: CSSProperties & Record<"--ems", number> = {
		"--ems": displayEms(dollars) + displayEms(raised) / 2,
	};
	return (
		<>
			<span className="sr-only">{amount} </span>
			<span aria-hidden="true" className="price display" style={style}>
				{dollars}
				{raised && <small>{raised}</small>}
			</span>
		</>
	);
}

/** How the box's size is known, said outright, over what it rests on. */
function SizeDetails({
	verdict,
	any,
}: {
	verdict: PlanVerdict;
	/** Whether the plan's model was picked for it, by "Any flagship". */
	any: boolean;
}) {
	return (
		<details>
			<summary className="min-h-7 w-fit cursor-pointer font-bold">
				{SIZE_LABEL[verdict.basis]}
			</summary>
			<PlanDetails verdict={verdict} any={any} className="pt-1 pb-2" />
		</details>
	);
}
