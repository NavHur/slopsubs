import { toggleTheme } from "#/lib/theme";
import { CHARTS_ID, SOURCES_ID } from "./anchors";

/** The wordmark, the ways down to the page's other parts, and the theme. */
export function PageHeader() {
	return (
		<header className="wrap flex flex-wrap items-center gap-x-4 pt-2.5 text-16md whitespace-nowrap max-[22.5rem]:gap-x-3 sm:gap-x-7 sm:pt-4">
			{/* A design call, not a fix: the full reload resets the page's client state (open lists, details), which a router Link would keep. */}
			{/* react-doctor-disable-next-line react-doctor/tanstack-start-no-anchor-element */}
			<a
				href="/"
				className="mr-auto text-24md font-black font-stretch-110% max-[22.5rem]:text-20md sm:text-28md sm:font-stretch-120%"
			>
				<Wordmark />
			</a>
			<PageLinks />
			<button
				type="button"
				aria-label="Toggle light and dark theme"
				onClick={toggleTheme}
				className="action min-h-11"
			>
				Theme
			</button>
		</header>
	);
}

/** Covered, then not: the page's one rule, on its own name. */
function Wordmark() {
	return (
		<>
			slop<span className="ml-[0.03em] tracking-[0.035em] hollow">subs</span>
		</>
	);
}

function PageLinks() {
	return (
		<nav aria-label="Page" className="flex gap-x-7">
			<a href={`#${CHARTS_ID}`} className="action flex min-h-11 items-center">
				Charts
			</a>
			<a
				href={`#${SOURCES_ID}`}
				className="action flex min-h-11 items-center max-sm:hidden"
			>
				Sources
			</a>
		</nav>
	);
}
