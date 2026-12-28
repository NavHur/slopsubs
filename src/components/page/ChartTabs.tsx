import { getRouteApi, useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { PINNABLE_CHARTS } from "#/lib/pinnable-charts";
import { useRenderedView } from "#/lib/sharedLink";
import { CHART_NAMES, DEFAULT_VIEW, type PinnableChart } from "#/lib/view";
import { isPlainPrimaryClick } from "../plainClick";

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

/** The charts by name, the open one solid and the others hollow. */
export function ChartTabs({
	open,
	onOpen,
}: {
	open: PinnableChart;
	onOpen: (chart: PinnableChart) => void;
}) {
	const hrefFor = useChartHref();
	return (
		<nav aria-label="Charts">
			<ul className="grid grid-cols-2 gap-x-3 text-[clamp(15px,4.7vw,20px)] font-black font-stretch-85% max-[22.5rem]:font-stretch-75% sm:flex sm:flex-wrap sm:gap-x-9 sm:text-28md sm:font-stretch-100%">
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
					"block py-1.5 leading-tight",
					!open && "hollow hover:underline",
				)}
			>
				{CHART_NAMES[chart]}
			</a>
		</li>
	);
}
