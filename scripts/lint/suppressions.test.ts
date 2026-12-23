import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { Commands } from "../effects/commands.ts";
import { TextFiles } from "../effects/files.ts";
import {
	ALLOWLIST_PATH,
	type AllowlistEntry,
	checkRepository,
	suppressionProblems,
	suppressionsIn,
} from "./suppressions.ts";

const TODAY = "2026-12-10";
const CHART = "src/components/chart/NewChart.tsx";

// The markup the chart parts copied before FocusablePoint held it.
const COPIED_POINT = `export function Point() {
	return (
		<g
			// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SVG has no native button
			role="button"
			tabIndex={0}
		/>
	);
}
`;

function entry(overrides: Partial<AllowlistEntry> = {}): AllowlistEntry {
	return {
		file: CHART,
		directive: "oxlint-disable-next-line jsx-a11y/prefer-tag-over-role",
		reason: "SVG has no native button.",
		expires: "2027-06-30",
		...overrides,
	};
}

function check(source: string, allowlist: AllowlistEntry[]) {
	return suppressionProblems(suppressionsIn(CHART, source), allowlist, TODAY);
}

describe("suppressionsIn", () => {
	it("reads line, block, and JSX comments, without the reason", () => {
		const source = [
			"/* eslint-disable */",
			"// @ts-nocheck",
			"const a = <div>{/* react-doctor-disable-next-line react-doctor/x */}</div>;",
			"/**",
			" * @ts-expect-error -- typed later",
			" */",
		].join("\n");
		expect(suppressionsIn("a.tsx", source)).toEqual([
			{ file: "a.tsx", line: 1, directive: "eslint-disable" },
			{ file: "a.tsx", line: 2, directive: "@ts-nocheck" },
			{
				file: "a.tsx",
				line: 3,
				directive: "react-doctor-disable-next-line react-doctor/x",
			},
			{ file: "a.tsx", line: 5, directive: "@ts-expect-error" },
		]);
	});

	it("ignores a directive in a string or mid-sentence in a comment", () => {
		const source = [
			'const text = "// oxlint-disable-next-line eqeqeq";',
			"// Never add an oxlint-disable here.",
		].join("\n");
		expect(suppressionsIn("a.ts", source)).toEqual([]);
	});

	it("fails loudly on a file it cannot parse", () => {
		expect(() => suppressionsIn("a.ts", "const = ;")).toThrow(
			expect.objectContaining({ _tag: "UnparsableSource", file: "a.ts" }),
		);
	});
});

describe("suppressionProblems", () => {
	it("names the shared chart primitives for a new unlisted suppression", () => {
		expect(check(COPIED_POINT, [])).toEqual([
			`Inline suppression in ${CHART}:4 (oxlint-disable-next-line jsx-a11y/prefer-tag-over-role). ` +
				"For SVG point/group a11y use FocusablePoint or LabelledGroupSvg in src/components/chart/; " +
				`otherwise add an allowlist entry with a reason in ${ALLOWLIST_PATH}.`,
		]);
	});

	it("gives generic guidance for an unrelated suppression", () => {
		expect(check("// @ts-ignore", [])).toEqual([
			`Inline suppression in ${CHART}:1 (@ts-ignore). Add an allowlist entry with a reason in ${ALLOWLIST_PATH}.`,
		]);
	});

	it("passes a suppression its entry lists", () => {
		expect(check(COPIED_POINT, [entry()])).toEqual([]);
	});

	it("covers one suppression per entry, so a second copy fails", () => {
		const twice = `${COPIED_POINT}\n${COPIED_POINT.replace("Point", "Other")}`;
		const problems = check(twice, [entry()]);
		expect(problems).toHaveLength(1);
		expect(problems[0]).toMatch(`Inline suppression in ${CHART}:14 `);
	});

	it("fails an entry without a reason", () => {
		for (const reason of [undefined, " "])
			expect(check(COPIED_POINT, [entry({ reason })])).toEqual([
				expect.stringContaining("has no reason"),
			]);
	});
});

describe("suppression expiry dates", () => {
	it("fails an entry past its date, but allows it on the date", () => {
		expect(check(COPIED_POINT, [entry({ expires: "2026-12-09" })])).toEqual([
			expect.stringContaining("expired on 2026-12-09"),
		]);
		expect(check(COPIED_POINT, [entry({ expires: TODAY })])).toEqual([]);
	});

	it.each(["soon", "generated", "2027-02-30", "2027-13-01", "2027-02-29"])(
		"rejects %s as an expiry for hand-written code",
		(expires) => {
			expect(check(COPIED_POINT, [entry({ expires })])).toEqual([
				expect.stringContaining('use a YYYY-MM-DD date, or "generated"'),
			]);
		},
	);

	it("allows a valid leap day", () => {
		expect(check(COPIED_POINT, [entry({ expires: "2028-02-29" })])).toEqual([]);
	});

	it("allows the generated marker only for the generated route tree", () => {
		const file = "src/routeTree.gen.ts";
		const directive = "eslint-disable";
		expect(
			suppressionProblems(
				suppressionsIn(file, "/* eslint-disable */"),
				[entry({ file, directive, expires: "generated" })],
				TODAY,
			),
		).toEqual([]);
	});

	it("fails an entry no suppression uses", () => {
		expect(check("export {};", [entry()])).toEqual([
			expect.stringContaining("matches no suppression. Delete the entry."),
		]);
	});
});

function runCheck(root: string, today = TODAY) {
	return Effect.runPromise(
		checkRepository(root, today).pipe(
			Effect.provide([Commands.layer, TextFiles.layer]),
		),
	);
}

describe("checkRepository", () => {
	it.each(["[{", '[{"expires":"generated"}]'])(
		"names the allowlist path for malformed data: %s",
		async (contents) => {
			const root = await mkdtemp(join(tmpdir(), "slopsubs-suppressions-"));
			const path = join(root, ALLOWLIST_PATH);
			try {
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, contents);
				await expect(runCheck(root)).rejects.toMatchObject({
					_tag: "InvalidJsonFile",
					path,
				});
				await expect(runCheck(root)).rejects.toThrow(path);
			} finally {
				await rm(root, { recursive: true, force: true });
			}
		},
	);
});

// CI runs every test, so this is where the pull request check enforces it.
it("lists every suppression in the repository with a current reason", async () => {
	const today = new Date().toISOString().slice(0, 10);
	await expect(runCheck(process.cwd(), today)).resolves.toEqual([]);
});
