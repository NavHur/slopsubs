// Lint and type-check suppressions are checked apart from Oxlint, since a
// directive can disable even the rule that would forbid it. Every first-party
// suppression must match an entry in the allowlist that gives its reason.
// Ported from NavHur/nearwork's scripts/check-no-suppressions.mjs.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { parseSync } from "vite-plus";

/** Where each first-party suppression is listed with its reason. */
export const ALLOWLIST_PATH = "scripts/lint/suppressions-allowlist.json";

/** An entry's `expires` for a generated file, which is never edited by hand. */
const GENERATED = "generated";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
// POSIX extended syntax, since git grep reads it too.
const DIRECTIVES =
	"(eslint|oxlint|react-doctor)-disable|@ts-(ignore|nocheck|expect-error)";
// A comment line that opens with a directive, after any `*` or `/` that frames it.
const DIRECTIVE_LINE = new RegExp(`^[\\s*/]*((?:${DIRECTIVES}).*)$`, "u");
const LINE_BREAK = /\r\n|[\r\n\u2028\u2029]/u;
const SOURCE_FILES = [
	"*.ts",
	"*.tsx",
	"*.js",
	"*.jsx",
	"*.mjs",
	"*.cjs",
	"*.mts",
	"*.cts",
];

/** One directive in a source comment, without its ` -- reason`. */
export type Suppression = { file: string; line: number; directive: string };

const AllowlistEntry = Schema.Struct({
	file: Schema.NonEmptyString,
	directive: Schema.NonEmptyString,
	reason: Schema.optional(Schema.String),
	/** A YYYY-MM-DD date to review the suppression by, or "generated". */
	expires: Schema.String,
});
export type AllowlistEntry = typeof AllowlistEntry.Type;

/** Reads the allowlist file's JSON; a malformed file throws. */
export const decodeAllowlist = Schema.decodeUnknownSync(
	Schema.Array(AllowlistEntry),
);

function directiveOf(text: string): string | undefined {
	const match = DIRECTIVE_LINE.exec(text);
	return match?.[1].split(" -- ")[0].trim();
}

function lineDirectives(text: string, index: number) {
	const directive = directiveOf(text);
	return directive ? [{ offset: index, directive }] : [];
}

/** The suppression directives in a file's comments; strings never count. */
export function suppressionsIn(file: string, source: string): Suppression[] {
	const { comments, errors } = parseSync(file, source);
	if (errors.length > 0)
		throw new Error(
			`Cannot parse ${file}: ${errors.map((error) => error.message).join("; ")}`,
		);
	return comments.flatMap((comment) => {
		const firstLine = source.slice(0, comment.start).split(LINE_BREAK).length;
		return comment.value
			.split(LINE_BREAK)
			.flatMap(lineDirectives)
			.map(({ offset, directive }) => ({
				file,
				line: firstLine + offset,
				directive,
			}));
	});
}

/** Tracked and untracked source files under `root` that may hold a directive. */
function candidateFiles(root: string): string[] {
	const result = spawnSync(
		"git",
		[
			"grep",
			"--untracked",
			"--exclude-standard",
			"-lzE",
			DIRECTIVES,
			"--",
			...SOURCE_FILES,
			":(exclude,attr:linguist-generated)",
			":(exclude,attr:linguist-vendored)",
		],
		{ cwd: root, encoding: "utf8" },
	);
	if (result.error) throw result.error;
	if (result.status === 1) return [];
	if (result.status !== 0) throw new Error(`git grep failed: ${result.stderr}`);
	return result.stdout.split("\0").filter(Boolean);
}

/** Every suppression directive in the repository at `root`. */
export function repositorySuppressions(root: string): Suppression[] {
	return candidateFiles(root).flatMap((file) =>
		suppressionsIn(file, readFileSync(join(root, file), "utf8")),
	);
}

function unlistedMessage({ file, line, directive }: Suppression) {
	return (
		`Inline suppression in ${file}:${line} (${directive}). ` +
		"For SVG point/group a11y use FocusablePoint or LabelledGroupSvg in " +
		"src/components/chart/; otherwise add an allowlist entry with a reason " +
		`in ${ALLOWLIST_PATH}.`
	);
}

function entryName({ file, directive }: AllowlistEntry) {
	return `Allowlist entry for ${file} (${directive}) in ${ALLOWLIST_PATH}`;
}

function expiryProblem(entry: AllowlistEntry, today: string) {
	if (entry.expires === GENERATED) return [];
	if (!ISO_DATE.test(entry.expires))
		return [
			`${entryName(entry)} expires "${entry.expires}"; use a YYYY-MM-DD date, or "${GENERATED}" for a generated file.`,
		];
	if (entry.expires < today)
		return [
			`${entryName(entry)} expired on ${entry.expires}. Fix the code and remove the suppression, or give a new date with a current reason.`,
		];
	return [];
}

function entryProblems(entry: AllowlistEntry, today: string): string[] {
	const reasonProblem = entry.reason?.trim()
		? []
		: [`${entryName(entry)} has no reason. Say why the suppression stays.`];
	return [...reasonProblem, ...expiryProblem(entry, today)];
}

const matches = (entry: AllowlistEntry, found: Suppression) =>
	entry.file === found.file && entry.directive === found.directive;

/**
 * What fails the check: a suppression no entry lists, an entry without a
 * reason or past its date, and an entry no suppression uses. Each entry
 * covers one suppression, so a second copy of a listed one still fails.
 * `today` is a YYYY-MM-DD date.
 */
export function suppressionProblems(
	found: readonly Suppression[],
	allowlist: readonly AllowlistEntry[],
	today: string,
): string[] {
	const unused = [...allowlist];
	const unlisted = found.filter((suppression) => {
		const index = unused.findIndex((entry) => matches(entry, suppression));
		if (index === -1) return true;
		unused.splice(index, 1);
		return false;
	});
	return [
		...unlisted.map(unlistedMessage),
		...allowlist.flatMap((entry) => entryProblems(entry, today)),
		...unused.map(
			(entry) =>
				`${entryName(entry)} matches no suppression. Delete the entry.`,
		),
	];
}

/** The repository's problems against its own allowlist. */
export function checkRepository(root: string, today: string): string[] {
	const allowlist = decodeAllowlist(
		JSON.parse(readFileSync(join(root, ALLOWLIST_PATH), "utf8")),
	);
	return suppressionProblems(repositorySuppressions(root), allowlist, today);
}
