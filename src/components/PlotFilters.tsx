import { cn } from "cn";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import { BENCHMARK_GROUPS, BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { PickerTab } from "./PickerTabs";

const FILTER_CONTROL =
	"h-10 rounded-md border border-line bg-bg text-fg transition-colors hover:border-subtle";

function BenchmarkOptions() {
	return BENCHMARK_GROUPS.map((group) => (
		<optgroup key={group.source} label={group.source}>
			{group.ids.map((id) => (
				<option key={id} value={id}>
					{BENCHMARK_VIEWS[id].tabLabel}
				</option>
			))}
		</optgroup>
	));
}

function Chevron() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.75}
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d="m6 9 6 6 6-6" />
		</svg>
	);
}

/** The benchmark every chart plots. A native select, so phones use their own picker. */
function BenchmarkSelect({
	value,
	onChange,
}: {
	value: BenchmarkId;
	onChange: (id: BenchmarkId) => void;
}) {
	return (
		<div className="relative flex min-w-0 max-sm:flex-1">
			<select
				aria-label="Benchmark that defines a task"
				value={value}
				onChange={(event) => {
					const { value: picked } = event.currentTarget;
					const id = BENCHMARK_IDS.find((known) => known === picked);
					if (id) onChange(id);
				}}
				// 16px on touch screens: iOS zooms the page into anything smaller.
				className={cn(
					FILTER_CONTROL,
					"w-full min-w-0 appearance-none truncate pr-8 pl-3 text-13md pointer-coarse:text-16md sm:w-auto",
				)}
			>
				<BenchmarkOptions />
			</select>
			<Chevron />
		</div>
	);
}

/** Opens the picker sheet on one list; the sidebar replaces it from `lg`. */
function PickerButton({
	label,
	count,
	onOpen,
}: {
	label: string;
	count: number;
	onOpen: (opener: HTMLButtonElement) => void;
}) {
	return (
		<button
			type="button"
			onClick={(event) => onOpen(event.currentTarget)}
			className={cn(
				FILTER_CONTROL,
				"flex shrink-0 items-center gap-1.5 px-2.5 text-14md sm:px-3 sm:text-13md lg:hidden",
			)}
		>
			{label}
			<span className="text-12md text-subtle tabular-nums">{count}</span>
		</button>
	);
}

/** What the charts plot: the benchmark, then the plans and models on them. */
export function PlotFilters({
	benchmark,
	onBenchmarkChange,
	counts,
	onOpenPicker,
	className,
}: {
	benchmark: BenchmarkId;
	onBenchmarkChange: (id: BenchmarkId) => void;
	/** How many plans and models are selected. */
	counts: Record<PickerTab, number>;
	/** Opens the picker on `tab`; `opener` is the button to refocus after. */
	onOpenPicker: (tab: PickerTab, opener: HTMLButtonElement) => void;
	className?: string;
}) {
	return (
		<div
			data-view-dependent
			className={cn("flex items-center gap-1.5 sm:gap-2", className)}
		>
			<BenchmarkSelect value={benchmark} onChange={onBenchmarkChange} />
			<PickerButton
				label="Plans"
				count={counts.plans}
				onOpen={(opener) => onOpenPicker("plans", opener)}
			/>
			<PickerButton
				label="Models"
				count={counts.models}
				onOpen={(opener) => onOpenPicker("models", opener)}
			/>
		</div>
	);
}
