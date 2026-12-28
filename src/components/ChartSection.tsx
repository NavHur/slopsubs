import type { NonEmptyReadonlyArray } from "effect/Array";
import { type ReactNode, use, useEffect, useEffectEvent } from "react";
import { ModelColorContext } from "#/components/chart/chartColors";
import type { ChartExport, ChartPng } from "#/lib/chart-export";
import type { ModelColor } from "#/lib/families";
import type { ChartPlot, DrawnItem } from "#/lib/pagePlot";
import type { PricingStyle } from "#/lib/series";
import {
	CHART_NAMES,
	chartLink,
	type ChartView,
	NO_LINKED_PINS,
	type PinnableChart,
} from "#/lib/view";
import type { PinLink } from "./chart/pinLink";
import { PinLinkContext } from "./chart/pinLink";
import { ChartServicesContext } from "./chartServices";
import { CopyLinkButton } from "./CopyLinkButton";
import { DownloadPngButton } from "./DownloadPngButton";
import { EffortFilter } from "./EffortFilter";

/** What the page hands every chart's section, whatever the chart draws. */
export type ChartFrame = {
	/** Every pricing on the page, which the keys list. */
	pricings: readonly PricingStyle[];
	view: ChartView;
	onViewChange: (patch: Partial<ChartView>) => void;
	/** Says what the chart shows. */
	sentence: ReactNode;
	/** The compared models it can't draw, and why. */
	undrawn: readonly string[];
};

/** The PNG, its title saying when its figures count a promotion: the image
 * leaves the page, and the note that says so. */
function promoTitled(png: ChartPng): ChartPng {
	return { ...png, title: `${png.title} (with usage promotions)` };
}

function downloadHandler<T>(
	plot: ChartPlot<T>,
	png: (items: NonEmptyReadonlyArray<T>) => ChartPng,
	exportPng: (image: ChartPng) => ChartExport,
	colorOf: ModelColor,
) {
	if (plot.kind === "empty") return null;
	return () => {
		const drawn = png(plot.drawn);
		// The export draws its chart on its own, so it takes the colors along.
		const chart = (
			<ModelColorContext value={colorOf}>{drawn.chart}</ModelColorContext>
		);
		const image = { ...drawn, chart };
		return exportPng(plot.promoted ? promoTitled(image) : image);
	};
}

/** Forgets pinned models and point details once the chart has none. */
function useUnpinWhenEmpty(link: PinLink, empty: boolean) {
	const clearPins = useEffectEvent(() => link.onChange(NO_LINKED_PINS));
	useEffect(() => {
		if (empty && link.pinned) clearPins();
	}, [empty, link.pinned]);
}

type SectionProps<C extends PinnableChart> = {
	id: C;
	/** What the chart draws, or why it draws nothing; see pagePlot. */
	plot: ChartPlot<DrawnItem[C]>;
	frame: Omit<ChartFrame, "pricings">;
	/** What changes how the chart is drawn or priced. */
	options: ReactNode;
	/** The chart and its key, for what its plot holds. */
	renderChart: (drawn: NonEmptyReadonlyArray<DrawnItem[C]>) => ReactNode;
	/** The PNG of what its plot holds. */
	png: (drawn: NonEmptyReadonlyArray<DrawnItem[C]>) => ChartPng;
	/** How its figures are worked out, below it even when it is empty. */
	note?: ReactNode;
};

/**
 * One chart, read from its page plot entry: a sentence saying what it shows,
 * its options, then what the entry draws or why it is empty, and how its
 * figures are worked out. Its link opens it with its pin. Its PNG holds what
 * the entry draws, and is off when it is empty.
 */
export function ChartSection<C extends PinnableChart>(props: SectionProps<C>) {
	const { LinkedPins } = use(ChartServicesContext);
	return (
		<LinkedPins chart={props.id}>
			{(link) => <PinnedSection {...props} link={link} />}
		</LinkedPins>
	);
}

/** The chart's link and its PNG, which wrap to the next line together. */
function ChartActions({
	link,
	onDownload,
}: {
	link: () => string;
	onDownload: (() => ChartExport) | null;
}) {
	return (
		<div className="flex flex-wrap gap-x-7">
			<CopyLinkButton link={link} />
			<DownloadPngButton onDownload={onDownload} />
		</div>
	);
}

function PinnedSection<C extends PinnableChart>({
	id,
	plot,
	frame: { sentence, undrawn, view, onViewChange },
	options,
	renderChart,
	png,
	note,
	link,
}: SectionProps<C> & { link: PinLink }) {
	const { exportChartPng } = use(ChartServicesContext);
	const colorOf = use(ModelColorContext);
	useUnpinWhenEmpty(link, plot.kind === "empty");
	const titleId = `${id}-title`;
	return (
		<section id={id} aria-labelledby={titleId} className="min-w-0">
			{/* The open tab says it on screen. */}
			<h2 id={titleId} className="sr-only">
				{CHART_NAMES[id]}
			</h2>
			{sentence}
			<div className="mt-3 mb-4 flex flex-wrap items-center gap-x-4 sm:gap-x-7">
				{options}
				<EffortFilter view={view} onViewChange={onViewChange} />
				<ChartActions
					link={() => chartLink(location.href, id)}
					onDownload={downloadHandler(plot, png, exportChartPng, colorOf)}
				/>
			</div>
			{plot.kind === "draws" ? (
				<PinLinkContext value={link}>{renderChart(plot.drawn)}</PinLinkContext>
			) : (
				<p className="border-3 border-fg p-4 text-20md font-bold">
					{plot.reason}
				</p>
			)}
			<div className="mt-5 flex max-w-[72ch] flex-col gap-2 text-17md leading-snug text-muted">
				{plot.kind === "draws" && plot.promoted && (
					<p className="font-bold">Includes usage promotions.</p>
				)}
				{undrawn.map((line) => (
					<p key={line}>{line}</p>
				))}
				{note}
			</div>
		</section>
	);
}
