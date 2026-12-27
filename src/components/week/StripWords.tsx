import { cn } from "cn";
import type { ReactNode } from "react";
import type { Plan } from "#/domain/model";
import { markedPrice } from "#/lib/verdictCopy";

/** The words on a run: what covers it, or that nothing does. */
export function StripWords({
	covers,
	current,
	side,
}: {
	/** The plan; null for paying per token, "none" where no plan is enough. */
	covers: Plan | null | "none";
	/** Whether this week falls in the run. */
	current: boolean;
	/** The end of the run that "No plan" stands at. */
	side: "start" | "end";
}) {
	return (
		<RunWords beside={current}>
			{covers === "none" ? (
				<NoPlan side={side} beside={current} />
			) : (
				<PlanAndPrice plan={covers} />
			)}
		</RunWords>
	);
}

/** Says so at one end of a run, clear of the handle that may be beside it. */
function NoPlan({ side, beside }: { side: "start" | "end"; beside: boolean }) {
	return (
		<span
			className={cn(beside ? "px-1.5" : "pr-1.5", side === "end" && "ml-auto")}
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
				"flex h-full flex-row-reverse flex-wrap justify-end gap-x-2 overflow-hidden text-15md leading-[calc(var(--strip-h)-4px)] font-black whitespace-nowrap *:h-full before:-ml-2 before:h-full",
				beside ? "px-3.5" : "px-1.5 @min-[9rem]:px-3",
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
