import {
	createFileRoute,
	type SearchSchemaInput,
} from "@tanstack/react-router";
import { PlansPage } from "#/components/page/PlansPage";
import { parseViewSearch, type ViewSearch } from "#/lib/view";

const TITLE = "Every plan against every size of week, SlopSubs";
const DESCRIPTION =
	"How much of each AI subscription's weekly cap a week of work takes, from the smallest week to the largest, and which plan holds each for the least money.";

export const Route = createFileRoute("/plans")({
	validateSearch: (search: Partial<ViewSearch> & SearchSchemaInput) =>
		parseViewSearch(search),
	head: () => ({
		meta: [
			{ title: TITLE },
			{ name: "description", content: DESCRIPTION },
			{ property: "og:title", content: TITLE },
			{ property: "og:description", content: DESCRIPTION },
			{ property: "og:url", content: "https://slopsubs.com/plans" },
			{ name: "twitter:title", content: TITLE },
			{ name: "twitter:description", content: DESCRIPTION },
		],
	}),
	component: PlansPage,
});
