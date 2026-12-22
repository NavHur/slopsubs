/** ScrollRow.tsx's FADE_PX; Node cannot load that JSX module. */
export const FADE_PX = 24;
/** ScrollRow.tsx's EDGE_SLACK_PX; Node cannot load that JSX module. */
export const EDGE_SLACK_PX = 2;
/** Sub-pixel rounding below the fade's edge that still counts as clear. */
export const CLEARANCE_TOLERANCE_PX = 0.5;

// Serialized as source by page.evaluate: the function may use only itself and
// browser globals, never module constants or helpers.

type LinkRow = { nav: string; fadePx: number; slackPx: number };

/** How far the current link sits inside the nav's unfaded band;
 * negative means part of it is faded or hidden. */
export const readLinkClearance = ({ nav, fadePx, slackPx }: LinkRow) => {
	const links = document.querySelector(nav);
	const row = links?.parentElement;
	const current = links?.querySelector("[aria-current]");
	if (!row || !current) throw new Error("No current section link");
	const box = row.getBoundingClientRect();
	const target = current.getBoundingClientRect();
	const maxScroll = row.scrollWidth - row.clientWidth;
	const fadeStart = row.scrollLeft > slackPx ? fadePx : 0;
	const fadeEnd = row.scrollLeft < maxScroll - slackPx ? fadePx : 0;
	return Math.min(
		target.left - (box.left + fadeStart),
		box.right - fadeEnd - target.right,
	);
};
