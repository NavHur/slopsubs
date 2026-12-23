// Check suppressions separately from Oxlint: a directive can disable its own rule.
// Ported from NavHur/nearwork.

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Data, Effect, Schema } from "effect";
import { parseSync } from "vite-plus";
import { Commands } from "../effects/commands.ts";
import { readJsonFile, TextFiles } from "../effects/files.ts";

/** Where each first-party suppression is listed with its reason. */
export const ALLOWLIST_PATH = "scripts/lint/suppressions-allowlist.json";

/** An entry's `expires` for a generated file, which is never edited by hand. */
const GENERATED = "generated";
const GENERATED_SOURCE = "src/routeTree.gen.ts";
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

/** A candidate source file the parser rejects. */
export class UnparsableSource extends Data.TaggedError("UnparsableSource")<{
	file: string;
	reasons: readonly string[];
}> {
	override get message() {
		return `Cannot parse ${this.file}: ${this.reasons.join("; ")}`;
	}
}

/** One directive in a source comment, without its ` -- reason`. */
export type Suppression = { file: string; line: number; directive: string };

const AllowlistEntrySchema = Schema.Struct({
	file: Schema.NonEmptyString,
	directive: Schema.NonEmptyString,
	reason: Schema.optional(Schema.String),
	/** A YYYY-MM-DD date to review the suppression by, or "generated". */
	expires: Schema.String,
});
export type AllowlistEntry = typeof AllowlistEntrySchema.Type;

const Allowlist = Schema.Array(AllowlistEntrySchema);

function directiveOf(text: string): string | undefined {
	const match = DIRECTIVE_LINE.exec(text);
	return match?.[1].split(" -- ")[0].trim();
}

function lineDirectives(text: string, offsetInComment: number) {
	const directive = directiveOf(text);
	return directive ? [{ offset: offsetInComment, directive }] : [];
}

/** The suppression directives in a file's comments; strings never count. */
export function suppressionsIn(file: string, source: string): Suppression[] {
	const { comments, errors } = parseSync(file, source);
	if (errors.length > 0)
		throw new UnparsableSource({
			file,
			reasons: errors.map((error) => error.message),
		});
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
const candidateFiles = Effect.fnUntraced(function* (root: string) {
	const commands = yield* Commands;
	const stdout = yield* commands.capture(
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
		{ cwd: pathToFileURL(root), acceptedExitCodes: [1] },
	);
	return stdout.split("\0").filter(Boolean);
});

/** Every suppression directive in the repository at `root`. */
const repositorySuppressions = Effect.fnUntraced(function* (root: string) {
	const files = yield* TextFiles;
	const candidates = yield* candidateFiles(root);
	const suppressions = yield* Effect.forEach(candidates, (file) =>
		Effect.flatMap(files.read(join(root, file)), (source) =>
			Effect.try({
				try: () => suppressionsIn(file, source),
				catch: (error) => {
					if (error instanceof UnparsableSource) return error;
					throw error;
				},
			}),
		),
	);
	return suppressions.flat();
});

function unlistedMessage({ file, line, directive }: Suppression) {
	const guidance = directive.includes("jsx-a11y/prefer-tag-over-role")
		? "For SVG point/group a11y use FocusablePoint or LabelledGroupSvg in src/components/chart/; otherwise add"
		: "Add";
	return (
		`Inline suppression in ${file}:${line} (${directive}). ` +
		`${guidance} an allowlist entry with a reason in ${ALLOWLIST_PATH}.`
	);
}

function entryName({ file, directive }: AllowlistEntry) {
	return `Allowlist entry for ${file} (${directive}) in ${ALLOWLIST_PATH}`;
}

function isCalendarDate(value: string) {
	if (!ISO_DATE.test(value)) return false;
	const date = new Date(value);
	return (
		!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
	);
}

function expiryProblem(entry: AllowlistEntry, today: string) {
	if (entry.expires === GENERATED && entry.file === GENERATED_SOURCE) return [];
	if (!isCalendarDate(entry.expires))
		return [
			`${entryName(entry)} expires "${entry.expires}"; use a YYYY-MM-DD date, or "${GENERATED}" for ${GENERATED_SOURCE}.`,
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

function matches(entry: AllowlistEntry, found: Suppression) {
	return entry.file === found.file && entry.directive === found.directive;
}

/** Each entry covers one suppression; it must have a reason and a current expiry. */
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
export const checkRepository = Effect.fnUntraced(function* (
	root: string,
	today: string,
) {
	const allowlist = yield* readJsonFile(Allowlist, join(root, ALLOWLIST_PATH));
	const found = yield* repositorySuppressions(root);
	return suppressionProblems(found, allowlist, today);
});
