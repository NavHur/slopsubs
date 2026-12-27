import { cn } from "cn";
import type { CSSProperties } from "react";
import { promotedUntil, type ShelfBox } from "#/lib/shelf";
import { markedPrice, type PlanVerdict, weekEnd } from "#/lib/verdictCopy";

/** One plan on its shelf: its box, with the week in it, and its price, name and
 * how the week ends on it. Pressing it opens what the box's size rests on. */
export function ShelfItem({
	box,
	answers,
	owned,
	open,
	onPress,
}: {
	box: ShelfBox;
	/** Whether it is the week's answer. */
	answers: boolean;
	/** Whether the visitor pays for it. */
	owned: boolean;
	open: boolean;
	onPress: () => void;
}) {
	return (
		<li className="shelf-item group">
			<Pack box={box} />
			<button
				type="button"
				aria-expanded={open}
				onClick={onPress}
				className={cn(
					"slip cursor-pointer text-17md leading-[1.22] lg:text-18md",
					answers && "plank",
					owned && !answers && "boxed",
				)}
			>
				<SlipWords verdict={box.verdict} answers={answers} owned={owned} />
			</button>
		</li>
	);
}

function Pack({ box: { verdict, side, red } }: { box: ShelfBox }) {
	const style: CSSProperties & Record<"--side" | "--red", number> = {
		"--side": side,
		"--red": red,
	};
	return (
		<span
			aria-hidden="true"
			data-estimated={verdict.basis === "estimated" || undefined}
			data-full={red >= side || undefined}
			className="pack"
			style={style}
		/>
	);
}

/** Why the answer's box is marked. */
const ANSWER_MARK = {
	fits: "The cheapest box that holds it",
	short: "Comes closest to holding it",
} satisfies Record<PlanVerdict["kind"], string>;

function capitalized(words: string): string {
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What the plan costs, how the week ends on it, and why it is marked. The
 * unseen commas part the lines for whoever hears them. */
function SlipWords({
	verdict,
	answers,
	owned,
}: {
	verdict: PlanVerdict;
	answers: boolean;
	owned: boolean;
}) {
	const { plan, kind } = verdict;
	const lines = [
		capitalized(weekEnd(verdict)),
		promotedUntil(verdict),
		answers ? ANSWER_MARK[kind] : null,
		owned ? "You pay for this" : null,
	].filter((line) => line !== null);
	return (
		<>
			<b className="slip-price block display">
				{markedPrice(plan)}
				<span className="sr-only"> a month, </span>
			</b>
			<b className="block text-18md group-hover:underline lg:text-20md">
				{plan.label}
			</b>
			{lines.map((line, i) => (
				<span key={line} className={cn("block", i > 0 && "font-bold")}>
					<span className="sr-only">, </span>
					{line}
				</span>
			))}
		</>
	);
}
