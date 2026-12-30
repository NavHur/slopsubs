import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback } from "react";
import { useRenderedView, useSettleLinkedView } from "#/lib/sharedLink";
import { DEFAULT_VIEW, linkSearch, type ViewSearch } from "#/lib/view";
import { ListOpener } from "../choose/ListOpener";
import { PlansSection } from "../plans/PlansSection";
import { PageFrame } from "./PageFrame";
import { useArrivalFocus } from "./useArrivalFocus";
import { useComparison } from "./useComparison";

const Route = getRouteApi("/plans");
const TITLE_ID = "plans-title";

/** Every plan against every size of week. */
export function PlansPage() {
	const view = useRenderedView(
		Route.useSearch({ structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const navigate = Route.useNavigate();
	useSettleLinkedView();
	useArrivalFocus(TITLE_ID);
	const update = useCallback(
		(patch: Partial<ViewSearch>) => {
			navigate({
				search: (prev) => ({ ...prev, ...patch }),
				replace: true,
				resetScroll: false,
			}).catch((cause: unknown) => reportError(cause));
		},
		[navigate],
	);
	const comparison = useComparison({ view, onChange: update });
	return (
		<PageFrame
			header={{ view, page: "plans", headingId: TITLE_ID }}
			comparison={comparison}
			planSources={<PlanSourcesLink view={view} />}
		>
			<PlansTitle api={comparison.api} />
			<div className="wrap list-openers">
				<ListOpener
					onOpen={() => comparison.lists.show("plans")}
					className="toggle"
				>
					Choose plans
				</ListOpener>
			</div>
			<PlansSection view={view} comparison={comparison} />
		</PageFrame>
	);
}

function PlanSourcesLink({ view }: { view: ViewSearch }) {
	return (
		<>
			Each plan&apos;s own sources are under its box on{" "}
			<Link to="/" search={linkSearch(view)} className="action">
				the page for your week
			</Link>
			, once you compare it.
		</>
	);
}

function PlansTitle({ api }: { api: boolean }) {
	return (
		<div className="page-top wrap">
			<h1 id={TITLE_ID} tabIndex={-1} className="page-title display">
				Every plan against every size of week
			</h1>
			<p className="page-note">
				Each row is one plan&apos;s box, filling up as the week grows. The label
				marks the cheapest box that holds each week
				{api && ", or paying per token where that costs less"}. Dashed edges are
				estimated sizes, solid ones published or measured.
			</p>
		</div>
	);
}
