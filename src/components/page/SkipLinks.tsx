import type { MouseEvent } from "react";
import { MODELS_ID, PLANS_ID } from "./anchors";

/** Brings a list to the top of what stands beside the page, and the focus to
 * its name. The browser's own way there would scroll the page as well. */
function goToList(event: MouseEvent<HTMLAnchorElement>) {
	const name = document.getElementById(event.currentTarget.hash.slice(1));
	const board = name?.closest(".board");
	const rail = board?.closest(".rail");
	if (!name || !board || !rail) return;
	event.preventDefault();
	name.focus({ preventScroll: true });
	rail.scrollTop +=
		board.getBoundingClientRect().top - rail.getBoundingClientRect().top;
}

/** The ways past what comes first. Without the lists beside the page, buttons
 * open them. */
export function SkipLinks({
	headingId,
}: {
	/** The ID of the page's heading. */
	headingId: string;
}) {
	return (
		<>
			<a href={`#${headingId}`} className="skip-link label">
				Skip to the comparison
			</a>
			<a
				href={`#${MODELS_ID}`}
				onClick={goToList}
				className="skip-link label max-lg:hidden"
			>
				Skip to the models
			</a>
			<a
				href={`#${PLANS_ID}`}
				onClick={goToList}
				className="skip-link label max-lg:hidden"
			>
				Skip to the plans
			</a>
		</>
	);
}
