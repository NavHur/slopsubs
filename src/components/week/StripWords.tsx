import { cn } from "cn";
import type { Plan } from "#/domain/model";
import { markedPrice } from "#/lib/verdictCopy";

/**
 * The words on a run: what covers it, or that nothing does. They are laid from
 * the last one back, on lines as tall as the strip, so one that doesn't fit
 * whole wraps out of sight.
 */
export function StripWords({
	covers,
	side,
}: {
	/** The plan; null for paying per token, "none" where no plan is enough. */
	covers: Plan | null | "none";
	/** The end of the run that "No plan" stands at. */
	side: "start" | "end";
}) {
	return (
		<span className="flex h-full flex-row-reverse flex-wrap justify-end gap-x-2 overflow-hidden px-1.5 text-15md leading-[calc(var(--strip-h)-4px)] font-black whitespace-nowrap *:h-full before:-ml-2 before:h-full @min-[9rem]:px-3">
			{covers === "none" ? (
				<span className={cn("px-1.5", side === "end" && "ml-auto")}>
					No plan
				</span>
			) : (
				<PlanAndPrice plan={covers} />
			)}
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
