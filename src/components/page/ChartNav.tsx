import { getRouteApi, useRouter } from "@tanstack/react-router";
import { type Ref, useImperativeHandle } from "react";
import { useRenderedView } from "#/lib/sharedLink";
import { useSectionNav } from "#/lib/useSectionNav";
import {
	CHART_SECTIONS,
	type ChartSectionId,
	DEFAULT_VIEW,
	initialSection,
	SECTION_NAMES,
	sectionParam,
	sectionView,
} from "#/lib/view";
import { useViewUpdate } from "#/lib/viewRoute";
import { SectionNav } from "../SectionNav";

const Route = getRouteApi("/");

const SECTION_LINKS = CHART_SECTIONS.map((id) => ({
	id,
	label: SECTION_NAMES[id],
}));

/** Jumps to a section the way its nav link does. */
export type SectionJump = (id: ChartSectionId) => void;

/** What ChartNav lends the page: its jumps to a section and to the linked one. */
export type SectionNavHandle = {
	scrollTo: SectionJump;
	jumpToLinked: () => void;
};

/** The linked section's nav, which writes the section in view to the URL. */
function useLinkedSectionNav() {
	// The URL's section, not the rendered one: the jump to it is set up on mount.
	const pin = Route.useSearch({ select: (search) => search.pin });
	const linkedChart = Route.useSearch({ select: initialSection });
	const update = useViewUpdate();
	return useSectionNav(CHART_SECTIONS, linkedChart, (chart) => {
		update({ chart: sectionParam(chart, pin) }).catch((cause: unknown) =>
			reportError(cause),
		);
	});
}

/** A section's href: the whole view, pins included, so a new tab keeps them. */
function useSectionHref() {
	const view = useRenderedView(
		Route.useSearch({ structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const router = useRouter();
	return (id: ChartSectionId) =>
		router.buildLocation({ to: "/", search: sectionView(view, id) }).href;
}

/**
 * The chart links. They own the section in view and the URL's `chart`, so
 * scrolling into another section re-renders the links, not the charts.
 * `navRef` lends their jumps to the rest of the page.
 */
export function ChartNav({ navRef }: { navRef: Ref<SectionNavHandle> }) {
	const sectionHref = useSectionHref();
	const nav = useLinkedSectionNav();
	useImperativeHandle(navRef, () => ({
		scrollTo: nav.scrollTo,
		jumpToLinked: nav.jumpToLinked,
	}));
	return (
		<SectionNav
			sections={SECTION_LINKS}
			active={nav.active}
			hrefFor={sectionHref}
			onSelect={nav.scrollTo}
		/>
	);
}
