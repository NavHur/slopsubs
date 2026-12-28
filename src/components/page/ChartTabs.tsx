import { getRouteApi, useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { PINNABLE_CHARTS } from "#/lib/pinnable-charts";
import { useRenderedView } from "#/lib/sharedLink";
import { CHART_NAMES, DEFAULT_VIEW, type PinnableChart } from "#/lib/view";
import { isPlainPrimaryClick } from "../plainClick";
import { CHART_TABS_ID } from "./anchors";

const Route = getRouteApi("/");

/** A chart's own link: the whole view, pins included, so a new tab keeps it. */
function useChartHref() {
	const view = useRenderedView(
		Route.useSearch({ structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const router = useRouter();
	return (chart: PinnableChart) =>
		router.buildLocation({ to: "/", search: { ...view, chart } }).href;
}

/** The charts by name, on a band of their own, the open one on a label. */
export function ChartTabs({
	open,
	onOpen,
}: {
	open: PinnableChart;
	onOpen: (chart: PinnableChart) => void;
}) {
	const hrefFor = useChartHref();
	return (
		<nav id={CHART_TABS_ID} aria-label="Charts" tabIndex={-1} className="band">
			<ul className="wrap grid grid-cols-2 pt-(--edge) @min-[50rem]/out:flex">
				{PINNABLE_CHARTS.map((chart) => (
					<ChartTab
						key={chart}
						chart={chart}
						href={hrefFor(chart)}
						open={chart === open}
						onOpen={onOpen}
					/>
				))}
			</ul>
		</nav>
	);
}

function ChartTab({
	chart,
	href,
	open,
	onOpen,
}: {
	chart: PinnableChart;
	href: string;
	open: boolean;
	onOpen: (chart: PinnableChart) => void;
}) {
	return (
		<li>
			<a
				href={href}
				aria-current={open || undefined}
				onClick={(event) => {
					if (!isPlainPrimaryClick(event)) return;
					event.preventDefault();
					onOpen(chart);
				}}
				className={cn(
					"block px-3 py-2.5 display text-24md @min-[44rem]/out:px-4 @min-[44rem]/out:py-3.5 @min-[44rem]/out:text-28md @min-[62rem]/out:px-5 @min-[62rem]/out:text-36md @min-[72rem]/out:text-40md",
					// A border over the band's edge, so no line shows between it and its chart.
					open ? "label -mb-px border-b border-transparent" : "hover:underline",
				)}
			>
				{CHART_NAMES[chart]}
			</a>
		</li>
	);
}
