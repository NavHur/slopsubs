import { Link } from "@tanstack/react-router";
import { toggleTheme } from "#/lib/theme";
import { linkSearch, type ViewSearch } from "#/lib/view";
import { CHART_TABS_ID, SOURCES_ID } from "./anchors";
import { UnloadedNotes } from "./UnloadedNotes";

const LINK = "action flex min-h-11 items-center";

type HeaderProps = {
	/** What is on screen, which the link to the other page keeps. */
	view: ViewSearch;
	page: "week" | "plans";
};

/** The wordmark, the site's other page, the ways down this one, and the theme. */
export function PageHeader(props: HeaderProps) {
	return (
		<header className="wrap flex flex-wrap items-center gap-x-3 pt-2 text-16md whitespace-nowrap xs:gap-x-4 xs:text-18md sm:gap-x-7 sm:pt-3 sm:text-20md">
			<UnloadedNotes />
			{/* A design call, not a fix: the full reload resets the page's client state (open lists, details), which a router Link would keep. */}
			{/* react-doctor-disable-next-line react-doctor/tanstack-start-no-anchor-element */}
			<a
				href="/"
				className="mr-auto display text-28md xs:text-32md sm:text-40md"
			>
				SlopSubs
			</a>
			<PageLinks {...props} />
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

/** The link to the other page stays hidden while a shared link's view loads:
 * until then it would lose that view. */
function PageLinks({ view, page }: HeaderProps) {
	const search = linkSearch(view);
	return (
		<nav aria-label="Page" className="flex gap-x-3 xs:gap-x-4 sm:gap-x-7">
			{page === "week" ? (
				<>
					<Link
						to="/plans"
						search={search}
						className={LINK}
						data-view-dependent
					>
						Every plan
					</Link>
					<a href={`#${CHART_TABS_ID}`} className={LINK}>
						Charts
					</a>
				</>
			) : (
				<Link to="/" search={search} className={LINK} data-view-dependent>
					Your week
				</Link>
			)}
			<a href={`#${SOURCES_ID}`} className={`${LINK} max-sm:hidden`}>
				Sources
			</a>
		</nav>
	);
}
