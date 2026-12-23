import { flushSync } from "react-dom";
import { PLAN_LIST_ID } from "./planListIds";

function focusFirstPlan(onShowPlans: () => void) {
	flushSync(onShowPlans);
	const list = document.getElementById(PLAN_LIST_ID);
	const first = list?.querySelector<HTMLElement>("input[type=checkbox]");
	(first ?? list)?.focus();
}

/**
 * The page's first Tab stop, shown only while focused: it moves focus past
 * the charts to the plans in the side panel. Below `lg` the panel is a sheet
 * whose opener comes a few stops in, so the link is left out there.
 */
export function SkipToPlans({
	onShowPlans,
}: {
	/** Selects the plans' tab, since a hidden list cannot take focus. */
	onShowPlans: () => void;
}) {
	return (
		<a
			href={`#${PLAN_LIST_ID}`}
			onClick={(event) => {
				event.preventDefault();
				focusFirstPlan(onShowPlans);
			}}
			className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:border focus:border-line focus:bg-panel focus:px-3 focus:py-2 focus:text-14md focus:font-medium focus:text-fg max-lg:hidden"
		>
			Skip to plans
		</a>
	);
}
