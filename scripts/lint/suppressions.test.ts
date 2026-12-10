import { describe, expect, it } from "vite-plus/test";
import {
	ALLOWLIST_PATH,
	type AllowlistEntry,
	checkRepository,
	decodeAllowlist,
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

const entry = (overrides: Partial<AllowlistEntry> = {}): AllowlistEntry => ({
	file: CHART,
	directive: "oxlint-disable-next-line jsx-a11y/prefer-tag-over-role",
	reason: "SVG has no native button.",
	expires: "2027-06-30",
	...overrides,
});

const check = (source: string, allowlist: AllowlistEntry[]) =>
	suppressionProblems(suppressionsIn(CHART, source), allowlist, TODAY);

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
			"Cannot parse a.ts",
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

	it("fails an entry past its date, never a generated one", () => {
		expect(check(COPIED_POINT, [entry({ expires: "2026-12-09" })])).toEqual([
			expect.stringContaining("expired on 2026-12-09"),
		]);
		expect(check(COPIED_POINT, [entry({ expires: TODAY })])).toEqual([]);
		expect(check(COPIED_POINT, [entry({ expires: "generated" })])).toEqual([]);
		expect(check(COPIED_POINT, [entry({ expires: "soon" })])).toEqual([
			expect.stringContaining('use a YYYY-MM-DD date, or "generated"'),
		]);
	});

	it("fails an entry no suppression uses", () => {
		expect(check("export {};", [entry()])).toEqual([
			expect.stringContaining("matches no suppression. Delete the entry."),
		]);
	});
});

describe("decodeAllowlist", () => {
	it("rejects an entry without a file or directive", () => {
		expect(() => decodeAllowlist([{ expires: "generated" }])).toThrow();
	});
});

// CI runs every test, so this is where the pull request check enforces it.
it("lists every suppression in the repository with a current reason", () => {
	const today = new Date().toISOString().slice(0, 10);
	expect(checkRepository(process.cwd(), today)).toEqual([]);
});
