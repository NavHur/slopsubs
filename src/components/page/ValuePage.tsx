import { Link } from "@tanstack/react-router";
import { linkSearch } from "#/lib/view";
import { ComparedPlans } from "../lineup/ComparedPlans";
import { ANSWER_ID } from "./anchors";
import { ChartsBlock } from "./ChartsBlock";
import { PageFrame } from "./PageFrame";
import { useValuePage } from "./useValuePage";

/** The compared plans on the visitor's week, and the charts behind that. */
export function ValuePage() {
	const { linked, comparison, charts } = useValuePage();
	return (
		<PageFrame
			header={{ view: linked, page: "week", headingId: ANSWER_ID }}
			comparison={comparison}
			planSources="Each compared plan's own sources are under the boxes."
		>
			<ComparedPlans comparison={comparison}>
				<Link
					to="/plans"
					search={linkSearch(linked)}
					className="action flex min-h-11 items-center text-18md"
				>
					See every size of week
				</Link>
			</ComparedPlans>
			<ChartsBlock charts={charts} onChoose={comparison.lists.show} />
		</PageFrame>
	);
}
