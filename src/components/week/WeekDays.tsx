import { cn } from "cn";
import { DAYS } from "#/lib/verdictCopy";

/** Monday to Sunday above names set across the week; narrow screens get
 * initials. */
export function WeekDays({
	initials = false,
	className,
}: {
	/** Whether wide screens print initials too. */
	initials?: boolean;
	className?: string;
}) {
	return (
		<div
			aria-hidden="true"
			className={cn("grid grid-cols-7 text-14md font-bold", className)}
		>
			{DAYS.map((day) => (
				<span key={day} className="border-l-2 border-current px-1.5 py-0.5">
					{day[0]}
					{!initials && <span className="max-lg:hidden">{day.slice(1)}</span>}
				</span>
			))}
		</div>
	);
}
