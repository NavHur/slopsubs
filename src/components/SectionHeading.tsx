import type { ReactNode } from "react";
import type { ChartExport } from "#/lib/chart-export";
import { type PinnableChart, SECTION_NAMES, sectionLink } from "#/lib/view";
import { CopyLinkButton } from "./CopyLinkButton";
import { DownloadPngButton } from "./DownloadPngButton";

type ActionProps = {
	id: PinnableChart;
	/** Exports the chart; null when there is nothing to export. */
	onDownload: (() => ChartExport) | null;
};

/** A chart section's name, then its promo note, controls and actions. */
export function SectionHeading({
	titleId,
	promoted,
	controls,
	...actions
}: ActionProps & {
	titleId: string;
	promoted: boolean;
	controls: ReactNode;
}) {
	return (
		// Keep desktop tab order. On phones, focus moves from the controls below the heading back up to Copy link beside the title.
		<div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
			<h2
				id={titleId}
				tabIndex={-1}
				className="text-17md font-semibold outline-none max-sm:min-w-0 max-sm:flex-1"
			>
				{SECTION_NAMES[actions.id]}
			</h2>
			<SectionTools promoted={promoted} controls={controls} {...actions} />
		</div>
	);
}

function SectionTools({
	promoted,
	controls,
	...actions
}: ActionProps & { promoted: boolean; controls: ReactNode }) {
	return (
		<div className="flex flex-wrap items-center gap-x-6 max-sm:contents">
			{promoted && (
				<p className="text-13md text-subtle max-sm:order-last max-sm:w-full">
					Includes promo pricing
				</p>
			)}
			{controls && (
				<div className="flex flex-wrap items-center gap-x-6 max-sm:order-last max-sm:w-full max-sm:justify-between">
					{controls}
				</div>
			)}
			<SectionActions {...actions} />
		</div>
	);
}

function SectionActions({ id, onDownload }: ActionProps) {
	return (
		<div className="-mr-2 flex items-center gap-1">
			<CopyLinkButton link={() => sectionLink(location.href, id)} />
			<div className="max-sm:hidden">
				<DownloadPngButton onDownload={onDownload} />
			</div>
		</div>
	);
}
