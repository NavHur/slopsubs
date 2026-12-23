import type { PricingStyle } from "#/lib/series";
import type { ChartView } from "#/lib/view";
import { PricingRow } from "./PricingRow";
import { PromoToggle } from "./PromoToggle";

export type PricingView = Pick<ChartView, "api" | "promos">;

/** What prices every chart counts: the API baseline, and promotions. */
export function PricingGroup({
	view,
	onViewChange,
	apiStyle,
}: {
	view: PricingView;
	onViewChange: (patch: Partial<PricingView>) => void;
	apiStyle: PricingStyle | undefined;
}) {
	return (
		<div className="mb-3">
			<h3 className="mb-1 text-12md font-medium text-subtle">Pricing</h3>
			<ApiRow view={view} onViewChange={onViewChange} apiStyle={apiStyle} />
			<PromoToggle view={view} onViewChange={onViewChange} />
		</div>
	);
}

function ApiRow({
	view,
	onViewChange,
	apiStyle,
}: {
	view: PricingView;
	onViewChange: (patch: Partial<PricingView>) => void;
	apiStyle: PricingStyle | undefined;
}) {
	return (
		<PricingRow
			label="Pay per token (API)"
			checked={view.api}
			onChange={() => onViewChange({ api: !view.api })}
			lineStyle={apiStyle}
			detail={
				<span className="text-11md text-subtle">list price, plan models</span>
			}
			value={
				<span className="whitespace-nowrap tabular-nums text-12md text-fg">
					1×
				</span>
			}
		/>
	);
}
