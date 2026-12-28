import { getRouteApi, Link } from "@tanstack/react-router";
import { leaderboards } from "#/data";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { useRenderedView, useSettleLinkedView } from "#/lib/sharedLink";
import { DEFAULT_VIEW, linkSearch, type ViewSearch } from "#/lib/view";
import { PageFooter } from "../PageFooter";
import { PlansSection } from "../plans/PlansSection";
import { PageHeader } from "./PageHeader";
import { useArrivalFocus } from "./useArrivalFocus";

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
	function update(patch: Partial<ViewSearch>) {
		navigate({
			search: (prev) => ({ ...prev, ...patch }),
			replace: true,
			resetScroll: false,
		}).catch((cause: unknown) => reportError(cause));
	}
	return (
		<>
			<PageHeader view={view} page="plans" />
			<main data-view-dependent>
				<PlansTitle />
				<PlansSection view={view} onChange={update} />
			</main>
			<PageFooter
				benchmark={BENCHMARK_VIEWS[view.benchmark]}
				fetchedAt={leaderboards[view.benchmark].fetchedAt}
			>
				Each plan&apos;s own sources are under its box on{" "}
				<Link to="/" search={linkSearch(view)} className="action">
					the page for your week
				</Link>
				.
			</PageFooter>
		</>
	);
}

function PlansTitle() {
	return (
		<div className="wrap pt-6 lg:pt-10">
			<h1
				id={TITLE_ID}
				tabIndex={-1}
				className="display text-52md text-balance lg:text-88md"
			>
				Every plan against every size of week
			</h1>
			<p className="mt-3 max-w-[76ch] text-18md leading-[1.35] lg:text-20md">
				Each row is one plan&apos;s box, filling up as the week grows. The label
				marks the cheapest box that holds each week, or paying per token where
				that costs less. Dashed edges are estimated sizes, solid ones published
				or measured.
			</p>
		</div>
	);
}
