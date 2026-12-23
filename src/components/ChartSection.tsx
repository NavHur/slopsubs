import { cn } from "cn";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { type ReactNode, use, useEffect, useEffectEvent } from "react";
import type { ChartExport, ChartPng } from "#/lib/chart-export";
import type { ChartPlot, DrawnItem } from "#/lib/pagePlot";
import { NO_LINKED_PINS, type PinnableChart } from "#/lib/view";
import type { PinLink } from "./chart/pinLink";
import { PinLinkContext } from "./chart/pinLink";
import { ChartServicesContext } from "./chartServices";
import { SectionHeading } from "./SectionHeading";

/** The PNG, its title saying when its figures count a promotion: the image
 * leaves the page, and the note and caveats that say so. */
function promoTitled(png: ChartPng): ChartPng {
	return { ...png, title: `${png.title} (promo pricing)` };
}

function downloadHandler<T>(
	plot: ChartPlot<T>,
	png: (items: NonEmptyReadonlyArray<T>) => ChartPng,
	exportPng: (image: ChartPng) => ChartExport,
) {
	if (plot.kind === "empty") return null;
	return () => {
		const image = png(plot.drawn);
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

/**
 * One plotted chart on the page, read from its page plot entry: an anchor
 * the section nav scrolls to, its name and controls, then what the entry
 * draws or why it is empty. Its link lands on the section with its pin. Its
 * PNG download (hidden on phones, which share the link instead) exports what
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

type SectionProps<C extends PinnableChart> = {
	id: C;
	/** The chart's page plot entry. */
	plot: ChartPlot<DrawnItem[C]>;
	/** The chart, and anything drawn with it, for what the entry holds. */
	renderChart: (drawn: NonEmptyReadonlyArray<DrawnItem[C]>) => ReactNode;
	/** The PNG of what the entry holds. */
	png: (drawn: NonEmptyReadonlyArray<DrawnItem[C]>) => ChartPng;
	controls?: ReactNode;
	/** What the chart shows, above it whether it draws or is empty. */
	lede?: ReactNode;
	className?: string;
};

function PinnedSection<C extends PinnableChart>({
	id,
	plot,
	renderChart,
	png,
	controls,
	lede,
	className,
	link,
}: SectionProps<C> & { link: PinLink }) {
	const { exportChartPng } = use(ChartServicesContext);
	useUnpinWhenEmpty(link, plot.kind === "empty");
	const titleId = `${id}-title`;
	return (
		<section
			id={id}
			aria-labelledby={titleId}
			className={cn(
				"flex scroll-mt-(--sticky-h) flex-col border-line px-4 pt-5 pb-6 not-first:border-t sm:px-7",
				className,
			)}
		>
			<SectionHeading
				id={id}
				titleId={titleId}
				promoted={plot.kind === "draws" && plot.promoted}
				controls={controls}
				onDownload={downloadHandler(plot, png, exportChartPng)}
			/>
			{lede}
			{plot.kind === "draws" ? (
				<PinLinkContext value={link}>{renderChart(plot.drawn)}</PinLinkContext>
			) : (
				<p className="grid flex-1 place-items-center py-10 text-center text-sm text-muted">
					{plot.reason}
				</p>
			)}
		</section>
	);
}
