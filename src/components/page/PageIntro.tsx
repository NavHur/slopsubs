/** Static copy, so it stays shown while a shared link's view is pending. */
export function PageIntro() {
	return (
		<div className="visible shrink-0 px-4 pt-4 pb-1 sm:px-7">
			<h1 className="text-18md leading-tight sm:text-20md font-semibold tracking-tight text-balance">
				What a task really costs on a subscription
			</h1>
			<p className="mt-1.5 max-w-[70ch] text-14md leading-5 text-pretty text-muted">
				Compare AI coding subscriptions by what a benchmark task costs on each
				plan. Answer three questions to find the cheapest plan that covers your
				week, or go straight to the charts.
			</p>
		</div>
	);
}
