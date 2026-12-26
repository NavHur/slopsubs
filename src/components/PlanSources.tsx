import { cn } from "cn";
import type { ReactNode } from "react";
import type { Plan } from "#/domain/model";
import type { WeeklyAllowance } from "#/domain/value";

type Cap = { plan: Plan; basis: WeeklyAllowance["basis"] };

/** A link to where one of a plan's figures comes from, named for the plan to
 * a screen reader, which may list links on their own. */
export function PlanSource({
	plan,
	href,
	children,
}: {
	plan: Plan;
	href: string;
	children: ReactNode;
}) {
	return (
		<a href={href} target="_blank" rel="noreferrer" className="action">
			<span className="sr-only">{plan.label}: </span>
			{children}
		</a>
	);
}

/** Links to sources side by side, each at least 24px tall for a finger. */
export function SourceRow({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	return (
		<p className={cn("flex flex-wrap gap-x-5 [&_a]:min-h-6", className)}>
			{children}
		</p>
	);
}

/** Where the cap was read: a report's own page, a published allowance's, or
 * failing both the plan's. */
function capSourceUrl({ plan, basis }: Cap): string {
	const cap =
		basis === "published" ? plan.publishedAllowance : plan.reportedCap;
	return cap?.url ?? plan.sourceUrl;
}

/** The vendor's page for a plan's price, and where its cap was read, for a row
 * of sources. */
export function PlanSources({ plan, basis }: Cap) {
	const capUrl = capSourceUrl({ plan, basis });
	const shared = capUrl === plan.sourceUrl;
	return (
		<>
			<PlanSource plan={plan} href={plan.sourceUrl}>
				{shared ? "Pricing and cap source" : "Pricing source"}
			</PlanSource>
			{!shared && (
				<PlanSource plan={plan} href={capUrl}>
					Cap source
				</PlanSource>
			)}
		</>
	);
}
