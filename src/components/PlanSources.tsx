import { cn } from "cn";
import { createContext, type ReactNode, use } from "react";
import type { Plan } from "#/domain/model";
import type { WeeklyAllowance } from "#/domain/value";

type Cap = { plan: Plan; basis: WeeklyAllowance["basis"] };

/** Whether the row's sources are links, or only names to read. */
const RowHasLinks = createContext(true);

/** The page a figure comes from. */
export function SourceLink({
	href,
	children,
}: {
	href: string;
	children: ReactNode;
}) {
	if (!use(RowHasLinks)) return <b className="font-bold">{children}</b>;
	return (
		<a href={href} target="_blank" rel="noreferrer" className="action">
			{children}
		</a>
	);
}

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
		<SourceLink href={href}>
			<span className="sr-only">{plan.label}: </span>
			{children}
		</SourceLink>
	);
}

/** Links to sources side by side, each at least 24px tall for a finger. */
export function SourceRow({
	className,
	linked = true,
	children,
}: {
	className?: string;
	/** Without links, the sources are named where they would be. */
	linked?: boolean;
	children: ReactNode;
}) {
	return (
		<RowHasLinks value={linked}>
			<p className={cn("flex flex-wrap gap-x-5 *:min-h-6", className)}>
				{children}
			</p>
		</RowHasLinks>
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
