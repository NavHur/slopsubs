import { plansPriced } from "#/lib/promos";
import {
	DEFAULT_MODELS_VIEW,
	isDefaultModelsView,
	planToggled,
} from "#/lib/view";
import { ModelPicker } from "../picker/ModelPicker";
import { PickerDialog } from "../picker/PickerDialog";
import { PickerPanel, type PickerTab, PickerTabs } from "../picker/PickerTabs";
import { PlanPicker } from "../picker/PlanPicker";
import type { ValuePageState } from "./useValuePage";

/** The plans and models the charts draw, on the open tab. */
export function Picker({
	page,
	tab,
}: {
	page: ValuePageState;
	tab: PickerTab;
}) {
	const { picker, plot } = page;
	const counts = {
		plans: plot.checkedPlans.length,
		models: plot.shownFamilies.length,
	};
	return (
		<PickerDialog
			tab={tab}
			tabs={<PickerTabs tab={tab} counts={counts} onSelect={picker.show} />}
			onClose={picker.close}
		>
			<PickerPanel tab={tab}>
				{tab === "plans" ? (
					<PlansOnCharts page={page} />
				) : (
					<ModelsOnCharts page={page} />
				)}
			</PickerPanel>
		</PickerDialog>
	);
}

function PlansOnCharts({ page: { view, update, plot } }: PageProps) {
	return (
		<PlanPicker
			plans={plansPriced(view.promos)}
			selected={plot.checkedPlans}
			styles={plot.pricings}
			onToggle={(id) => update(planToggled(view, id))}
		/>
	);
}

function ModelsOnCharts({ page: { view, update, plot, coverage } }: PageProps) {
	return (
		<ModelPicker
			selection={{
				selected: plot.shownFamilies,
				onSelect: (families) => update({ families }),
			}}
			hiddenEfforts={plot.hiddenEfforts}
			onHideEfforts={(hideReasoning) => update({ hideReasoning })}
			coverage={coverage}
			onReset={
				isDefaultModelsView(view) ? null : () => update(DEFAULT_MODELS_VIEW)
			}
		/>
	);
}

type PageProps = { page: ValuePageState };
