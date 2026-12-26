// Renders a refresh's change set as the body of the standing refresh PR.

import type { PriceChange } from "../src/domain/data-changes-prices.ts";
import type {
	DataChanges,
	FamilyChange,
	ScoreChange,
	ValueChange,
} from "../src/domain/data-changes.ts";
import { printedScoreGap, SCORE_DECIMALS } from "../src/domain/rounding.ts";
import { BENCHMARK_VIEWS } from "../src/lib/benchmarks.ts";
import { formatMultiple, formatUsd } from "../src/lib/format.ts";
import { describeEndingSoon, type EndingSoon } from "./offer-expiry.ts";

/**
 * Lines past this per section are counted, not listed, to keep the PR readable.
 * Scores and the Briefcase section list every move because the reviewer has to
 * see each one (data-refresh.md, "Score moves").
 */
const MAX_LINES_PER_CAPPED_SECTION = 40;

/** Why a body with new data can still list nothing. */
const UNLISTED_CHANGES =
	"No plan value, price, score or model changed. The new data is in figures this summary leaves out, such as cost per task, or in score moves too small to change the printed score.";

function section(title: string, lines: string[]): string[] {
	return lines.length ? [`### ${title}`, "", ...lines, ""] : [];
}

function cappedSection(title: string, lines: string[]): string[] {
	const shown = lines.slice(0, MAX_LINES_PER_CAPPED_SECTION);
	const more = lines.length - shown.length;
	if (more) shown.push(`- …and ${more} more`);
	return section(title, shown);
}

/** A printed move with its sign: "+0.1", "−2.5". */
function signed(move: number): string {
	return `${move > 0 ? "+" : "−"}${Math.abs(move).toFixed(SCORE_DECIMALS)}`;
}

function scoreMove(s: ScoreChange, format: (score: number) => string): string {
	switch (s.kind) {
		case "moved":
			return `${format(s.before)} → ${format(s.after)} (${signed(printedScoreGap(s.before, s.after))})`;
		case "new":
			return `new, ${format(s.after)}`;
		case "unscored":
			return `${format(s.before)}, no longer scored`;
		default:
			return s satisfies never;
	}
}

/** Highlight larger moves without blocking refreshes (docs/agents/data-refresh.md, "AA Briefcase moves"). */
const BRIEFCASE_LISTED_MOVE_ELO = 3;

function isListedBriefcaseMove(s: ScoreChange): boolean {
	return (
		s.benchmark === "aa-briefcase" &&
		s.kind === "moved" &&
		Math.abs(printedScoreGap(s.before, s.after)) > BRIEFCASE_LISTED_MOVE_ELO
	);
}

function briefcaseMoveLine(s: ScoreChange): string {
	const view = BENCHMARK_VIEWS[s.benchmark];
	return `- ${s.name} (${s.effortLabel}): ${scoreMove(s, view.formatScore)}`;
}

function scoreLine(s: ScoreChange): string {
	const view = BENCHMARK_VIEWS[s.benchmark];
	return `- ${view.tabLabel}: ${s.name} (${s.effortLabel}) ${scoreMove(s, view.formatScore)}`;
}

type Formatter = (value: number) => string;

/** Coarsest first: a pair that reads the same at one is shown at the next. */
const USD_FORMATS: readonly [Formatter, ...Formatter[]] = [
	formatUsd,
	(value) => `$${Number(value.toPrecision(4))}`,
	(value) => `$${Number(value.toPrecision(8))}`,
	(value) => `$${value}`,
];
const MULTIPLE_FORMATS: readonly [Formatter, ...Formatter[]] = [
	formatMultiple,
	(value) => `${value.toFixed(2)}×`,
	(value) => `${value.toFixed(4)}×`,
	(value) => `${value}×`,
];

/** Both sides as text, finer than usual when the usual would match. */
function formatPair(
	was: number | null,
	now: number | null,
	formats: readonly [Formatter, ...Formatter[]],
	missing: string,
): [string, string] {
	function show(value: number | null) {
		return value === null ? missing : formats[0](value);
	}
	if (was === null || now === null) {
		return [show(was), show(now)];
	}
	const format = formats.find((f) => f(was) !== f(now)) ?? formats[0];
	return [format(was), format(now)];
}

function priceLine(p: PriceChange): string {
	const input = formatPair(p.before.input, p.after.input, USD_FORMATS, "none");
	const output = formatPair(
		p.before.output,
		p.after.output,
		USD_FORMATS,
		"none",
	);
	const name = p.effortLabel ? `${p.name} (${p.effortLabel})` : p.name;
	return `- ${name}: ${input[0]} / ${output[0]} → ${input[1]} / ${output[1]} per MTok (input / output)`;
}

function valueLine(v: ValueChange): string {
	const [was, now] = formatPair(
		v.before,
		v.after,
		MULTIPLE_FORMATS,
		"no known cap",
	);
	return `- ${v.label}, ${v.name} (\`${v.family}\`): ${was} → ${now} API value per dollar`;
}

function familyLine({ name, family }: FamilyChange): string {
	return `- ${name} (\`${family}\`)`;
}

function fileList(files: readonly string[]): string {
	return files.map((f) => `\`${f}\``).join(", ");
}

/** The PR body: offers about to end first, since they halt the next refreshes
 * once they do, then the large Briefcase moves the reviewer is asked to look
 * at, then plan values, since those are what people buy on. */
export function renderDataChanges(
	changes: DataChanges,
	endingSoon: readonly EndingSoon[],
): string {
	const warnings = section(
		"Offers ending soon",
		endingSoon.map(
			(offer) => `- ${describeEndingSoon(offer).replaceAll("<", "\\<")}`,
		),
	);
	const lines = [
		...section(
			`AA Briefcase moves over ${BRIEFCASE_LISTED_MOVE_ELO} Elo, taken from AA`,
			changes.scores.filter(isListedBriefcaseMove).map(briefcaseMoveLine),
		),
		...cappedSection("Plan value multiples", changes.planValues.map(valueLine)),
		...cappedSection("List prices", changes.prices.map(priceLine)),
		...section("Scores", changes.scores.map(scoreLine)),
		...cappedSection(
			"Models added to the catalog",
			changes.familiesAdded.map(familyLine),
		),
		...cappedSection(
			"Models dropped from the catalog",
			changes.familiesRemoved.map(familyLine),
		),
	];
	const changed = changes.changedFiles.length
		? `Files with new data: ${fileList(changes.changedFiles)}.`
		: "No data changed.";
	const refetched = changes.refetchedFiles.length
		? ` Only refetched: ${fileList(changes.refetchedFiles)}.`
		: "";
	const unlisted =
		!lines.length && changes.changedFiles.length ? [UNLISTED_CHANGES, ""] : [];
	return [...warnings, ...lines, ...unlisted, changed + refetched].join("\n");
}
