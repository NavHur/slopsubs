import {
	isDefaultModelsView,
	planToggled,
	DEFAULT_MODELS_VIEW,
} from "#/lib/view";
import { FamilyList } from "../FamilyList";
import { ReasoningFilter } from "../ModelFilters";
import { PickerPanel, PickerTabs } from "../PickerTabs";
import { PlanList } from "../Sidebar";
import { SidePanel } from "../SidePanel";
import { benchmarkCoverage } from "./coverage";
import type { ValuePageState } from "./useValuePage";

/** The plans and models, beside the charts or in a sheet over them. */
export function PickerSheet({ page }: { page: ValuePageState }) {
	const { sheet, pickedCounts } = page;
	return (
		<SidePanel
			title="Plans & models"
			tabs={
				<PickerTabs
					tab={sheet.tab}
					counts={pickedCounts}
					onSelect={sheet.setTab}
				/>
			}
			view={sheet.tab}
			open={sheet.open}
			onClose={sheet.close}
			opener={sheet.openerRef}
		>
			<PlansPanel page={page} />
			<ModelsPanel page={page} />
		</SidePanel>
	);
}

function PlansPanel({ page }: { page: ValuePageState }) {
	const { view, update, plot, sheet } = page;
	return (
		<PickerPanel id="plans" tab={sheet.tab}>
			<PlanList
				selected={plot.checkedPlans}
				styles={plot.pricings}
				view={view}
				onViewChange={update}
				onToggle={(id) => update(planToggled(view, id))}
			/>
		</PickerPanel>
	);
}

function ModelsPanel({ page }: { page: ValuePageState }) {
	const { view, update, plot, sheet } = page;
	return (
		<PickerPanel id="models" tab={sheet.tab}>
			<FamilyList
				selected={plot.shownFamilies}
				filters={
					<ReasoningFilter
						hidden={plot.hiddenEfforts}
						onChange={(hideReasoning) => update({ hideReasoning })}
					/>
				}
				isDefault={isDefaultModelsView(view)}
				coverage={benchmarkCoverage(view.benchmark)}
				onSelect={(next) => update({ families: next })}
				onReset={() => update(DEFAULT_MODELS_VIEW)}
				onReveal={() => sheet.setTab("models")}
			/>
		</PickerPanel>
	);
}
