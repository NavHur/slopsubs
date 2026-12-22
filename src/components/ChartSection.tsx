import { cn } from "cn";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { type ReactNode, useEffect, useEffectEvent } from "react";
import { type ChartPng, exportChartPng } from "#/lib/chart-export";
import type { ChartPlot, DrawnItem } from "#/lib/pagePlot";
import {
	NO_LINKED_PINS,
	type PinnableChart,
	SECTION_NAMES,
	sectionLink,
} from "#/lib/view";
import { useLinkedPins } from "#/lib/viewRoute";
import { PinLinkContext } from "./chart/pinLink";
import { CopyLinkButton, DownloadPngButton } from "./HeaderActions";

/** The PNG, its title saying when its figures count a promotion: the image
 * leaves the page, and the note and caveats that say so. */
function promoTitled(png: ChartPng): ChartPng {
	return { ...png, title: `${png.title} (promo pricing)` };
}

function downloadHandler<T>(
	plot: ChartPlot<T>,
	png: (items: NonEmptyReadonlyArray<T>) => ChartPng,
) {
	if (plot.kind === "empty") return null;
	return () => {
		const image = png(plot.drawn);
		return exportChartPng(plot.promoted ? promoTitled(image) : image);
	};
}

/**
 * One plotted chart on the page, read from its page plot entry: an anchor
 * the section nav scrolls to, its name and controls, then what the entry
 * draws or why it is empty. Its link lands on the section with its pin. Its
 * PNG download (hidden on phones, which share the link instead) exports what
 * the entry draws, and is off when it is empty.
 */
export function ChartSection<C extends PinnableChart>({
	id,
	plot,
	draw,
	png,
	controls,
	lede,
	className,
}: {
	id: C;
	/** The chart's page plot entry. */
	plot: ChartPlot<DrawnItem[C]>;
	/** The chart, and anything drawn with it, for what the entry holds. */
	draw: (drawn: NonEmptyReadonlyArray<DrawnItem[C]>) => ReactNode;
	/** The PNG of what the entry holds. */
	png: (drawn: NonEmptyReadonlyArray<DrawnItem[C]>) => ChartPng;
	controls?: ReactNode;
	/** What the chart shows, above it whether it draws or is empty. */
	lede?: ReactNode;
	className?: string;
}) {
	const link = useLinkedPins(id);
	const clearPins = useEffectEvent(() => link.onChange(NO_LINKED_PINS));
	useEffect(() => {
		if (plot.kind === "empty" && link.pinned) clearPins();
	}, [plot.kind, link.pinned]);
	const titleId = `${id}-title`;
	const exportPng = downloadHandler(plot, png);
	return (
		<section
			id={id}
			aria-labelledby={titleId}
			className={cn(
				"flex scroll-mt-(--sticky-h) flex-col border-line px-4 pt-5 pb-6 not-first:border-t sm:px-7",
				className,
			)}
		>
			{/* Keep desktop tab order. On phones, focus moves from the controls below the heading back up to Copy link beside the title. */}
			<div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
				<h2
					id={titleId}
					tabIndex={-1}
					className="text-[17px] font-semibold outline-none max-sm:min-w-0 max-sm:flex-1"
				>
					{SECTION_NAMES[id]}
				</h2>
				<div className="flex flex-wrap items-center gap-x-6 max-sm:contents">
					{plot.kind === "draws" && plot.promoted && (
						<p className="text-[13px] text-subtle max-sm:order-last max-sm:w-full">
							Includes promo pricing
						</p>
					)}
					{controls && (
						<div className="flex flex-wrap items-center gap-x-6 max-sm:order-last max-sm:w-full max-sm:justify-between">
							{controls}
						</div>
					)}
					<div className="-mr-2 flex items-center gap-1">
						<CopyLinkButton link={() => sectionLink(location.href, id)} />
						<div className="max-sm:hidden">
							<DownloadPngButton onDownload={exportPng} />
						</div>
					</div>
				</div>
			</div>
			{lede}
			{plot.kind === "draws" ? (
				<PinLinkContext value={link}>{draw(plot.drawn)}</PinLinkContext>
			) : (
				<p className="grid flex-1 place-items-center py-10 text-center text-sm text-muted">
					{plot.reason}
				</p>
			)}
		</section>
	);
}
