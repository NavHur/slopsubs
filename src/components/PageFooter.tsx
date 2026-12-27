import type { ReactNode } from "react";
import type { BenchmarkView } from "#/lib/benchmarks";
import { formatDay } from "#/lib/format";
import { SOURCES_ID } from "./page/anchors";

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a href={href} target="_blank" rel="noreferrer" className="action">
			{children}
		</a>
	);
}

/** Where the benchmark scores and plan caps come from, and when a refresh last
 * changed any of the site's data (one that changes nothing keeps the old date). */
export function PageFooter({
	benchmark,
	fetchedAt,
	children,
}: {
	benchmark: BenchmarkView;
	fetchedAt: string;
	/** Where to find each plan's own sources. */
	children: ReactNode;
}) {
	return (
		<footer data-view-dependent className="band">
			<div className="wrap flex flex-col gap-3 pt-10 pb-14 text-18md leading-[1.4] *:max-w-[76ch] lg:pt-14 lg:pb-20 lg:text-20md">
				<h2
					id={SOURCES_ID}
					tabIndex={-1}
					className="mb-1 scroll-mt-10 display text-44md lg:scroll-mt-14 lg:text-64md"
				>
					Where the numbers come from
				</h2>
				<BenchmarkSources benchmark={benchmark} />
				<CapSources>{children}</CapSources>
				<LastChange fetchedAt={fetchedAt} />
			</div>
		</footer>
	);
}

function LastChange({ fetchedAt }: { fetchedAt: string }) {
	return (
		<p>
			The data last changed on{" "}
			<time dateTime={fetchedAt}>{formatDay(fetchedAt)}</time>.
		</p>
	);
}

function BenchmarkSources({
	benchmark: { tabLabel, source, costSource },
}: {
	benchmark: BenchmarkView;
}) {
	return (
		<p>
			The {tabLabel} figures come from{" "}
			<SourceLink href={source.url}>{source.name}</SourceLink>
			{costSource && (
				<>
					, with task costs from{" "}
					<SourceLink href={costSource.url}>{costSource.name}</SourceLink>
				</>
			)}
			.
		</p>
	);
}

function CapSources({ children }: { children: ReactNode }) {
	return (
		<p>
			A weekly cap is the vendor&apos;s published figure or an estimate until we
			measure it. The estimates come from{" "}
			<SourceLink href="https://www.youtube.com/watch?v=nYA0yASgaZI">
				Theo&apos;s numbers
			</SourceLink>
			,{" "}
			<SourceLink href="https://mypriors.com/builder">
				mypriors&apos; plan builder
			</SourceLink>{" "}
			for Google&apos;s plans,{" "}
			<SourceLink href="https://docs.z.ai/devpack/overview">
				Z.ai&apos;s credit rates
			</SourceLink>{" "}
			valued at list price, and{" "}
			<SourceLink href="https://github.com/NavHur/slopsubs/blob/main/research/plans.md">
				our own gauge readings
			</SourceLink>{" "}
			for Muse Code. {children}
		</p>
	);
}
