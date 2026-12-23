import { ChartSettingsMenu, ThemeToggle } from "../HeaderActions";
import { PlotFilters } from "../PlotFilters";
import type { ValuePageState } from "./useValuePage";

/** One sticky row from sm. On phones its two halves part: the logo scrolls away and the filters stick. */
export function PageHeader({ page }: { page: ValuePageState }) {
	const { view, update, sheet, pickedCounts } = page;
	return (
		<header
			inert={sheet.open}
			className="z-20 shrink-0 border-line bg-bg max-sm:contents sm:sticky sm:top-0 sm:flex sm:h-(--header-h) sm:items-center sm:gap-3 sm:border-b sm:px-7 lg:static"
		>
			<BrandBar
				labels={view.labels}
				onLabelsChange={(labels) => update({ labels })}
			/>
			<PlotFilters
				benchmark={view.benchmark}
				onBenchmarkChange={(id) => update({ benchmark: id })}
				counts={pickedCounts}
				onOpenPicker={sheet.openOn}
				className="border-line bg-bg max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:h-(--filters-h) max-sm:border-y max-sm:px-4"
			/>
		</header>
	);
}

type SettingsProps = {
	labels: boolean;
	onLabelsChange: (labels: boolean) => void;
};

function BrandBar(settings: SettingsProps) {
	return (
		<div className="flex h-[52px] shrink-0 items-center px-4 sm:flex-1 sm:px-0">
			{/* A design call, not a fix: the full reload resets the page's client state (open panels, hover), which a router Link would keep. */}
			{/* react-doctor-disable-next-line react-doctor/tanstack-start-no-anchor-element */}
			<a href="/" className="text-22md font-semibold tracking-tight">
				slop<span className="text-accent">subs</span>
			</a>
			<DisplaySettings {...settings} />
		</div>
	);
}

function DisplaySettings({ labels, onLabelsChange }: SettingsProps) {
	return (
		<div
			data-view-dependent
			className="ml-auto flex items-center gap-1 max-sm:-mr-3"
		>
			<ThemeToggle />
			<div className="max-sm:hidden">
				<ChartSettingsMenu labels={labels} onLabelsChange={onLabelsChange} />
			</div>
		</div>
	);
}
