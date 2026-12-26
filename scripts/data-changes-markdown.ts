// Renders a refresh's change set as the body of the standing refresh PR.

import type {
	FigureMove,
	FrontierChange,
	IdentityChange,
	PlanFieldChange,
	TaskFigure,
	TaskFigureChange,
} from "../src/domain/data-changes-details.ts";
import { LISTED_TASK_FIGURE_RATIO } from "../src/domain/data-changes-details.ts";
import type { PriceChange } from "../src/domain/data-changes-prices.ts";
import type {
	DataChanges,
	FamilyChange,
	ScoreChange,
	ValueChange,
} from "../src/domain/data-changes.ts";
import { printedScoreGap, SCORE_DECIMALS } from "../src/domain/rounding.ts";
import { BENCHMARK_VIEWS } from "../src/lib/benchmarks.ts";
import {
	formatDuration,
	formatMultiple,
	formatTokens,
	formatUsd,
} from "../src/lib/format.ts";
import { describeEndingSoon, type EndingSoon } from "./offer-expiry.ts";

/**
 * Lines past this per section are counted, not listed, to keep the PR readable.
 * Scores, the Briefcase section and the frontier list every change because the
 * reviewer has to see each one (data-refresh.md, "Score moves", "Frontier").
 */
const MAX_LINES_PER_CAPPED_SECTION = 40;

/** What a body with new data leaves to the diff, printed whatever else it lists. */
const UNLISTED_CHANGES = `Not listed here: cost, token and time moves within ${LISTED_TASK_FIGURE_RATIO}×, score moves too small to change the printed score, and the scores (AA Briefcase ratings aside), prices and task figures of rows no chart shows (eval rows in \`aa-evals.json\`, models no plan covers). The diff has them.`;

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

const FIGURE_FORMATS = {
	cost: USD_FORMATS,
	tokens: [formatTokens, (value) => `${value}`],
	time: [
		formatDuration,
		(value) => `${Number(value.toPrecision(3))}s`,
		(value) => `${value}s`,
	],
} as const satisfies Record<TaskFigure, readonly [Formatter, ...Formatter[]]>;

function figureMove({ figure, before, after }: FigureMove): string {
	const [was, now] = formatPair(before, after, FIGURE_FORMATS[figure], "none");
	return `${figure} ${was} → ${now}`;
}

function taskFigureLine(c: TaskFigureChange): string {
	const view = BENCHMARK_VIEWS[c.benchmark];
	return `- ${view.tabLabel}: ${c.name} (${c.effortLabel}) ${c.figures.map(figureMove).join(", ")}`;
}

function frontierEntry(entry: FrontierChange["before"]): string {
	return entry ? `${entry.tier}, ${entry.color}` : "not on the frontier";
}

function frontierLine({ family, name, before, after }: FrontierChange): string {
	return `- ${name} (\`${family}\`): ${frontierEntry(before)} → ${frontierEntry(after)}`;
}

function identityLine({
	name,
	family,
	efforts,
	moves,
}: IdentityChange): string {
	const fields = moves.map((m) => `${m.field} ${m.before} → ${m.after}`);
	return `- ${name} (\`${family}\`, ${efforts.join(", ")}): ${fields.join("; ")}`;
}

function planFieldLine(c: PlanFieldChange): string {
	switch (c.kind) {
		case "changed":
			return `- ${c.label} (\`${c.planId}\`): ${c.fields.map((f) => `\`${f}\``).join(", ")}`;
		case "added":
			return `- ${c.label} (\`${c.planId}\`): new plan`;
		case "removed":
			return `- ${c.label} (\`${c.planId}\`): plan removed`;
		default:
			return c satisfies never;
	}
}

function familyLine({ name, family }: FamilyChange): string {
	return `- ${name} (\`${family}\`)`;
}

function fileList(files: readonly string[]): string {
	return files.map((f) => `\`${f}\``).join(", ");
}

/** Large Briefcase moves first, since the reviewer is asked to look at them,
 * then plan values, since those are what people buy on. */
function listedSections(changes: DataChanges): string[] {
	return [
		...section(
			`AA Briefcase moves over ${BRIEFCASE_LISTED_MOVE_ELO} Elo, taken from AA`,
			changes.scores.filter(isListedBriefcaseMove).map(briefcaseMoveLine),
		),
		...cappedSection("Plan value multiples", changes.planValues.map(valueLine)),
		...cappedSection("Plan fields", changes.planFields.map(planFieldLine)),
		...cappedSection("List prices", changes.prices.map(priceLine)),
		...section("Scores", changes.scores.map(scoreLine)),
		...cappedSection(
			`Cost, tokens or time per task moved over ${LISTED_TASK_FIGURE_RATIO}×, largest first, then figures that appeared or went away`,
			changes.taskFigures.map(taskFigureLine),
		),
		...section("Frontier", changes.frontier.map(frontierLine)),
		...cappedSection(
			"Model names, labs, effort labels, order and deprecation",
			changes.identities.map(identityLine),
		),
		...cappedSection(
			"Models added to the catalog",
			changes.familiesAdded.map(familyLine),
		),
		...cappedSection(
			"Models dropped from the catalog",
			changes.familiesRemoved.map(familyLine),
		),
	];
}

/** The caveat and the files line, which stays last. */
function closingLines(changes: DataChanges): string[] {
	const changed = changes.changedFiles.length
		? `Files with new data: ${fileList(changes.changedFiles)}.`
		: "No data changed.";
	const refetched = changes.refetchedFiles.length
		? ` Only refetched: ${fileList(changes.refetchedFiles)}.`
		: "";
	const unlisted = changes.changedFiles.length ? [UNLISTED_CHANGES, ""] : [];
	return [...unlisted, changed + refetched];
}

/** The PR body: offers about to end first, since they halt the next refreshes
 * once they do, then the listed changes. */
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
	return [
		...warnings,
		...listedSections(changes),
		...closingLines(changes),
	].join("\n");
}
