# slopsubs architecture findings

Reviewed 2026-12-19 on main at `cfe366115f72e38c9974617a596a8ae0187687fa`.

Findings stay open until a later review or change closes them. Partly resolved means the named work remains open. Possibly resolved means the evidence suggests a fix but closure is unconfirmed. The latest dated assessment supersedes earlier statuses.

## New on 2026-12-19

- **Scroll after the shared view has settled (Strong, open).** The first scroll runs at mount. A linked quiz result can push the target down afterward, as reported in #210. Each reader of useRenderedView separately schedules the page reveal. Let the page coordinate the initial jump and reveal once the linked result and charts have rendered. In check-shared-links.ts, open a completed quiz with chart=tradeoffs and check the section position under the sticky navigation. (sharedLink.ts, useSectionNav.ts, routes/index.tsx)

- **Keep comparisons when opening a section in a new tab (Strong, open).** ChartNav builds anchor URLs from a view stripped of pin and vs. Modified clicks use these URLs, while ordinary clicks and Copy link keep the comparison. Use one rule to derive the section destination for all three paths. With a Pinned point and Held point on another chart, compare the plan-fit navigation href with `sectionLink(location.href, "plan-fit")`. Both should set `chart=plan-fit` and preserve `pin` and `vs`. (routes/index.tsx, SectionNav.tsx, view.ts)

- **Resolve a chart’s linked points together (Worth exploring, open).** Empty sections clear pins, range charts keep only one point, and interactive charts reject comparisons of a point with itself. The link module translates references separately. Let the link module check the plotted points and whether the chart supports comparisons before passing on the selection. Check the visible details and rewritten URL for missing points, self-comparisons and a range chart link with vs. (ChartSection.tsx, RangeChart.tsx, pinLink.ts, focusState.ts)

## Earlier findings

- **2026-12-19** Still open. value.ts checks publishedAllowance first and PlanRow.tsx checks reportedCap first. value.ts and reported-multiples.ts both define 52 / 12. Earlier findings — [open 2026-12-12, Worth exploring (#69): one tagged Cap source ships as two nullable fields, runtime/UI choose in opposite orders, weeks-per-month constant defined twice] [reopened 2026-12-05 as Worth exploring: ship cap source as one tagged union; its two readers check fields in opposite orders, no plan sets both yet] The original build issue (2026-11-28) is resolved. Each plan entry now declares one tagged CapSource in cap-source.ts, but the shipped fields remain nullable.

- **2026-12-19** Partly resolved. emphasis.ts owns fading, but ValueChart still decides which tied points and families stay lit. Earlier findings — [open 2026-12-12, Worth exploring: move frontier emphasis out of the value chart, fits in the interactive plot module] [reopened 2026-12-05 as Worth exploring: whole 'Faded' rule into emphasis.ts; Pareto frontier/tie fading still worked out in ValueChart] The original duplication (2026-11-28) is resolved. Both fade levels now live in emphasis.ts.

- **2026-12-19** Possibly resolved. Sidebar, fit, data-changes and valueLines now call planValue. Earlier finding — [possibly resolved 2026-11-29] Deepen the Plan value module — capacity → allowance → multiple chain written by four callers; `servedBy`/`gapIn` duplication. (first seen 2026-11-28; deepened by recent PRs per 2026-11-29 review)

- **2026-12-19** Possibly resolved by #196. ChartSection now reads one Page plot entry and gates drawing and PNG export on the same decision. All four sections use ChartSection for the empty state and export, with coverage in ChartSection.test.tsx. The sections supply their own legends. This resolves the folded export and key finding (Worth exploring, first seen 2026-11-29, raised 2026-12-05, folded 2026-12-12).
  - On 2026-12-05 and 2026-12-12 the Strong finding concerned repeated draw decisions. The route and sections interpreted a separate empty record and repeated the timed-point rule, risking a blank message.
  - The original 2026-11-28 finding, refined 2026-11-29, also covered repeated series construction, inconsistent hidden efforts in tests, reconstructing plan and API lines from series IDs and pricing style failures during render.

- **2026-12-19** Still open. aa-evals.ts still applies soleDefault in resolveRow after reading placed records. A focused importAaEvals check confirmed the loss. With no fresh figures, Sonnet’s omniscience row at `max` retained cost, tokens and time from a prior `max` row. Changing only the prior effort to `default` left all three null. aa-task-figures.ts looks up prior figures by family, effort and eval after placement. Add a regression test for a record that moves and verify its identity before carrying figures across efforts. Earlier findings — [narrowed 2026-12-12 (PRs #164/#165 merged): now 'One Catalog place rule for both importers', Worth exploring — eval import still re-places rows with its own soleDefault rule; carried-forward figures stored by place silently lost when a row moves; soleDefault may never fire and could just be deleted] [open, Strong, top pick 2026-12-05: importers disagree on a reasoning record with no named effort (catalogEffort aa-site.ts:82 -> 'default', recordEffort aa-evals.ts:121 -> null); runbook checks it by hand; last 3 matching fixes touched only the benchmark importer] One AA model-page reader for both importers — same records decoded with two schemas; 2026-11-29 adds: each refresh fetches the same pages twice and the second importer only works after the first. (first seen 2026-11-28)

- **2026-12-19** Not rechecked. Earlier finding — [possibly resolved 2026-11-29] Give each generated data file one owner — not raised in 2026-11-29 review. (first seen 2026-11-28)

- **2026-12-19** Possibly resolved. plotSpace.ts imports both LOG_TICK_MANTISSAS and logTickValues from geometry.ts. Earlier finding — [possibly resolved 2026-11-29] Share one log-tick ladder across charts — not raised in 2026-11-29 review. (first seen 2026-11-28)

- **2026-12-19** Still open. benchmark-args.test.ts confirms that a bare `--html` yields an empty list, which requests live pages. Earlier finding — [possibly resolved 2026-11-29] Benchmark import `--html` flag accepts no value and fetches live pages — not raised in 2026-11-29 review (unverified). (first seen 2026-11-28)

- **2026-12-19** Still speculative. PlanFitSection owns temporary answers and focus while fitQuiz handles question transitions. Earlier findings — [reappeared 2026-12-12 as Speculative 'One week split for the plan-fit quiz'; code unchanged since mid-November] [possibly resolved 2026-12-05, not raised] Plan-fit quiz behind one transition — URL catch-up and focus rules live in PlanFitSection, where most quiz fix commits landed. (first seen 2026-11-29)

- **2026-12-19** Resolved by #164. The CLI calls `importBenchmarks`, which requires shipped scores and has coverage in benchmark-import.test.ts. The Strong finding from 2026-12-05 concerned untested CLI logic and an empty default that silently disabled acceptance of previously published scores (e416adf). Marked possibly resolved on 2026-12-12.

- **2026-12-19** Not rechecked. Earlier finding — [possibly resolved 2026-12-12, not raised] [open 2026-12-05] One score gate per benchmark: eval-score rule lives only in the runbook (c4a997c applied it by hand). Worth exploring. (first seen 2026-12-05)

- **2026-12-19** Still open. catalog.ts, data-changes.ts and leaderboards.ts independently construct family@effort keys. Earlier finding — [possibly resolved 2026-12-12, not raised] [open 2026-12-05] Catalog index for the family@effort key, hand-built in eight places. Speculative. (first seen 2026-12-05)

- **2026-12-19** Possibly resolved by #197. Both charts use InteractivePlot for focus, details and model naming. InteractivePlot.test.tsx checks pinning at width 960 with Labels off. Earlier findings — [open 2026-12-12] One interactive plot module behind both chart shells (Strong, top pick 2026-12-12): ValueChart and TradeoffChart each run focus, point placement, tooltip, model tags, and already disagree. Bug: wide screen with Labels off, the value chart draws neither tags nor legend (geometry.ts:59-72, ValueChart.tsx:245), so nothing to click to pin a model. Fix 5e4a09e touched 8 files. (first seen 2026-12-12)

- **2026-12-19** Possibly resolved by #195. The refresh summary compares Printed scores and uses printedScoreGap for the change. data-changes.test.ts covers 31.65 and 31.55. Earlier findings — [open 2026-12-12] A score change knows how it is printed (Strong, small, 2026-12-12): "did it move" vs printing use different rounding in three modules, e.g. 31.65 → 31.55 prints "31.6 → 31.6 −0.1"; the bug in issues #120 and #130. (first seen 2026-12-12)

- [note] 2026-12-12 review: data-side reviewer thinks issue #111 is stale (no throw left in data-side domain or import code).

- [note] 2026-12-01, 11:57 AM ET: No lint-exception cleanup thread opened. The 2026-12-01 size/complexity audit found only correctly handled generated dataset JSON (lint ignore + linguist-generated; four files over 20,000 bytes correctly skipped) and no grandfathered unallowlisted text files or inline complexity disables.
