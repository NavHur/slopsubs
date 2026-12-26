import { SkipToPlans } from "../SkipToPlans";
import { PageHeader } from "./PageHeader";
import { PageMain } from "./PageMain";
import { PickerSheet } from "./PickerSheet";
import { useOldValuePage } from "./useOldValuePage";

export function ValuePage() {
	const page = useOldValuePage();
	return (
		<div className="flex min-h-dvh flex-col bg-bg text-fg lg:h-dvh">
			<SkipToPlans onShowPlans={() => page.sheet.setTab("plans")} />
			<PageHeader page={page} />
			<div
				data-view-dependent
				className="flex-1 lg:grid lg:min-h-0 lg:grid-cols-[1fr_288px]"
			>
				<PageMain page={page} />
				<PickerSheet page={page} />
			</div>
		</div>
	);
}
