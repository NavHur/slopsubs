# slopsubs architecture findings

Reviewed 2026-12-19 on main at `cfe366115f72e38c9974617a596a8ae0187687fa`.

## New on 2026-12-19

- **Scroll after the shared view has settled (Strong, open).** The first scroll runs at mount. A linked quiz result can push the target down afterward, as reported in #210. Each reader of useRenderedView separately schedules the page reveal. Let the page coordinate the initial jump and reveal once the linked result and charts have rendered. In check-shared-links.ts, open a completed quiz with chart=tradeoffs and check the section position under the sticky navigation. (sharedLink.ts, useSectionNav.ts, routes/index.tsx)

- **Keep comparisons when opening a section in a new tab (Strong, open).** ChartNav builds anchor URLs from a view stripped of pin and vs. Modified clicks use these URLs, while ordinary clicks and Copy link keep the comparison. Use one rule to derive the section destination for all three paths. Compare the rendered link and copied link for plan-fit with a Pinned point and Held point on another chart. (routes/index.tsx, SectionNav.tsx, view.ts)

- **Resolve a chart’s linked points together (Worth exploring, open).** Empty sections clear pins, range charts keep only one point, and interactive charts reject comparisons of a point with itself. The link module translates references separately. Let the link module check the plotted points and whether the chart supports comparisons before passing on the selection. Check the visible details and rewritten URL for missing points, self-comparisons and a range chart link with vs. (ChartSection.tsx, RangeChart.tsx, pinLink.ts, focusState.ts)

## Earlier findings

- **2026-12-19** Still open. value.ts checks publishedAllowance first and PlanRow.tsx checks reportedCap first. value.ts and reported-multiples.ts both define 52 / 12. Earlier findings — [open 2026-12-12, Worth exploring (#69): one tagged Cap source ships as two nullable fields, runtime/UI choose in opposite orders, weeks-per-month constant defined twice] [reopened 2026-12-05 as Worth exploring: ship cap source as one tagged union; its two readers check fields in opposite orders, no plan sets both yet] Give each Plan one declared cap source — six string-keyed tables joined by a `??` chain in `build-plans.ts`. (first seen 2026-11-28; 2026-11-29 review says PRs #131-#133 deepened cap source work)

- **2026-12-19** Partly resolved. emphasis.ts owns fading, but ValueChart still decides which tied points and families stay lit. Earlier findings — [open 2026-12-12, Worth exploring: move frontier emphasis out of the value chart, fits in the interactive plot module] [reopened 2026-12-05 as Worth exploring: whole 'Faded' rule into emphasis.ts; Pareto frontier/tie fading still worked out in ValueChart] Put chart emphasis behind one module — near-copy reducers in `highlight.ts`/`pointDetails.ts`, 0.15 vs 0.12 fade. (first seen 2026-11-28; 2026-11-29 review says chart focus was deepened by recent PRs)

- [possibly resolved 2026-11-29] Deepen the Plan value module — capacity → allowance → multiple chain written by four callers; `servedBy`/`gapIn` duplication. (first seen 2026-11-28; deepened by recent PRs per 2026-11-29 review)

- **2026-12-19** Possibly resolved by #196. ChartSection now reads one Page plot entry and gates drawing and PNG export on the same decision. Earlier findings — [open 2026-12-12, Strong: 'A chart section reads its page plot entry' — route and three sections each handle draw-or-empty their own way, ChartSection checks again; routes/index.tsx most-changed file, untested] [open, refined 2026-12-05 as Strong 'Finish the page plot': pagePlot returns data + separate `empty` record, each chart re-decides if it draws, tradeoff section repeats the timed-point rule; disagreement shows a blank message] [refined 2026-11-29] Build the plotted page once, from the view — series built three times, `styleOf` can throw during render. 2026-11-29 splits it into: (a) one module turning a chart view into what the page plots (ValueView chain hand-built at src/routes/index.tsx:178-195; two tests pass hiddenEfforts: [] while the page hides "none" by default), and (b) value points returned as plan lines + API lines (seriesFor/valuePoints flatten to seriesId strings, four consumers rebuild lines; MissingPricingStyle can fail during render). (first seen 2026-11-28) [folded 2026-12-12 into 'chart section reads its page plot entry'] [open, Worth exploring 2026-12-05; routes/index.tsx 66 commits] Each chart section should own its export, empty state and key — TradeoffSection does; the other three are inline in the route and their exports are untested. (first seen 2026-11-29)

- **2026-12-19** Still open. aa-evals.ts still applies soleDefault in resolveRow after reading placed records. The earlier concern about losing carried-forward figures remains unverified. Earlier findings — [narrowed 2026-12-12 (PRs #164/#165 merged): now 'One Catalog place rule for both importers', Worth exploring — eval import still re-places rows with its own soleDefault rule; carried-forward figures stored by place silently lost when a row moves; soleDefault may never fire and could just be deleted] [open, Strong, top pick 2026-12-05: importers disagree on a reasoning record with no named effort (catalogEffort aa-site.ts:82 -> 'default', recordEffort aa-evals.ts:121 -> null); runbook checks it by hand; last 3 matching fixes touched only the benchmark importer] One AA model-page reader for both importers — same records decoded with two schemas; 2026-11-29 adds: each refresh fetches the same pages twice and the second importer only works after the first. (first seen 2026-11-28)

- [possibly resolved 2026-11-29] Give each generated data file one owner — not raised in 2026-11-29 review. (first seen 2026-11-28)

- [possibly resolved 2026-11-29] Share one log-tick ladder across charts — not raised in 2026-11-29 review. (first seen 2026-11-28)

- [possibly resolved 2026-11-29] Benchmark import `--html` flag accepts no value and fetches live pages — not raised in 2026-11-29 review (unverified). (first seen 2026-11-28)

- **2026-12-19** Still speculative. PlanFitSection owns temporary answers and focus while fitQuiz handles question transitions. Earlier findings — [reappeared 2026-12-12 as Speculative 'One week split for the plan-fit quiz'; code unchanged since mid-November] [possibly resolved 2026-12-05, not raised] Plan-fit quiz behind one transition — URL catch-up and focus rules live in PlanFitSection, where most quiz fix commits landed. (first seen 2026-11-29)

- [possibly resolved 2026-12-12, not raised] [open 2026-12-05] Benchmark import needs a testable entry point like importAaEvals: logic in untested script main; shipped scores optional, default [] (catalog.ts:87) silently disables accepting already-published AA scores (e416adf fixed exactly that). Strong. (first seen 2026-12-05)

- [possibly resolved 2026-12-12, not raised] [open 2026-12-05] One score gate per benchmark: eval-score rule lives only in the runbook (c4a997c applied it by hand). Worth exploring. (first seen 2026-12-05)

- [possibly resolved 2026-12-12, not raised] [open 2026-12-05] Catalog index for the family@effort key, hand-built in eight places. Speculative. (first seen 2026-12-05)

- **2026-12-19** Possibly resolved by #197. Both charts use InteractivePlot for focus, details and model naming. InteractivePlot.test.tsx checks pinning at width 960 with Labels off. Earlier findings — [open 2026-12-12] One interactive plot module behind both chart shells (Strong, top pick 2026-12-12): ValueChart and TradeoffChart each run focus, point placement, tooltip, model tags, and already disagree. Bug: wide screen with Labels off, the value chart draws neither tags nor legend (geometry.ts:59-72, ValueChart.tsx:245), so nothing to click to pin a model. Fix 5e4a09e touched 8 files. (first seen 2026-12-12)

- **2026-12-19** Possibly resolved by #195. The refresh summary compares Printed scores and uses printedScoreGap for the change. data-changes.test.ts covers 31.65 and 31.55. Earlier findings — [open 2026-12-12] A score change knows how it is printed (Strong, small, 2026-12-12): "did it move" vs printing use different rounding in three modules, e.g. 31.65 → 31.55 prints "31.6 → 31.6 −0.1"; the bug in issues #120 and #130. (first seen 2026-12-12)

- [note] 2026-12-12 review: data-side reviewer thinks issue #111 is stale (no throw left in data-side domain or import code).
