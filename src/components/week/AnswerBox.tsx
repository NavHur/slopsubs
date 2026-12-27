import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";
import { boxName } from "#/lib/boxName";
import type { PlanVerdict } from "#/lib/verdictCopy";
import type { WeekAnswer } from "#/lib/weekCopy";

export const ANSWER_ID = "week-answer";

/** How high a week lies that has no box to fill. */
const LOOSE = 0.55;
/** The most boxes a week is drawn as needing, however many it does. */
const MOST_USED = 9;

/** How much of its box the week takes: over 1 when the box is too small. */
function boxUsed(verdict: PlanVerdict | null): number {
	return verdict ? Math.min(MOST_USED, 1 / verdict.weeks) : LOOSE;
}

/**
 * The answer, as the box it comes in: the plan's name on the front and the
 * week, in red, as high as it fills the plan's cap. The words that change the
 * week lie on it. A week whose answer isn't a plan has no box around it.
 */
export function AnswerBox({
	answer: { name, verdict },
	children,
}: {
	answer: WeekAnswer;
	children: ReactNode;
}) {
	const used = boxUsed(verdict);
	const style: CSSProperties & Record<"--used", number> = { "--used": used };
	return (
		<div
			data-boxed={verdict !== null || undefined}
			data-loose={verdict === null || undefined}
			data-over={used > 1 || undefined}
			data-estimated={verdict?.basis === "estimated" || undefined}
			className={cn("hero", verdict && "boxed")}
			style={style}
		>
			<span aria-hidden="true" className="hero-week" />
			<BoxTitle name={name} verdict={verdict} />
			<div className="relative z-2">{children}</div>
		</div>
	);
}

function BoxTitle({
	name,
	verdict,
}: {
	name: string;
	verdict: PlanVerdict | null;
}) {
	return (
		<h1 id={ANSWER_ID} tabIndex={-1} className="@container relative z-2">
			<BoxName name={name} />
			{verdict && (
				<span className="sr-only">
					{verdict.kind === "fits"
						? " holds your week"
						: " comes closest to holding your week"}
				</span>
			)}
		</h1>
	);
}

/** The name as large as it fits, on a phone in two lines. */
function BoxName({ name }: { name: string }) {
	const { lines, whole, widest } = boxName(name);
	const style: CSSProperties & Record<"--line" | "--half", number> = {
		"--line": whole,
		"--half": widest,
	};
	return (
		<span className="box-name display" style={style}>
			{lines.map((line, i) => (
				<span key={line}>
					{line}
					{i < lines.length - 1 && " "}
				</span>
			))}
		</span>
	);
}
