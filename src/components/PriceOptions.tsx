import type { ChartFrame } from "./ChartSection";
import { CheckField } from "./CheckField";
import { PromoToggle } from "./PromoToggle";

/** Whether the plans' models are drawn at API prices too. */
export function ApiOption({
	frame: { view, onViewChange },
}: {
	frame: ChartFrame;
}) {
	return (
		<CheckField checked={view.api} onChange={(api) => onViewChange({ api })}>
			API prices
		</CheckField>
	);
}

/** Whether every chart counts usage promotions. */
export function PromoOption({
	frame: { view, onViewChange },
}: {
	frame: ChartFrame;
}) {
	return (
		<PromoToggle
			promos={view.promos}
			onChange={(promos) => onViewChange({ promos })}
		/>
	);
}
