import { isExampleWeek, type MeasuredWeek } from "#/lib/weekUnit";

/** How a visitor finds the size of their own week, which they may not know the
 * page asks for while it still shows its example. */
export function WeekHelp({ week }: { week: MeasuredWeek }) {
	return (
		<details>
			<summary className="min-h-7 w-fit cursor-pointer font-bold">
				{isExampleWeek(week)
					? "This is an example week. How big is yours?"
					: "How big is your week?"}
			</summary>
			<p className="max-w-[76ch] pt-1 pb-2">
				<a
					href="https://ccusage.com/guide/weekly-reports"
					target="_blank"
					rel="noreferrer"
					className="action"
				>
					ccusage
				</a>{" "}
				reads the logs that Claude Code, Codex and other coding agents leave on
				your computer. Its weekly report says what each of your weeks would have
				cost at API prices. You can also count a week in a benchmark&apos;s
				tasks.
			</p>
		</details>
	);
}
