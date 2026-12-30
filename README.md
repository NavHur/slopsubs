slopsubs: which AI plan holds your week

[`PRODUCT.md`](PRODUCT.md) says who it is for, and [`DESIGN.md`](DESIGN.md) what
its colors, type and shapes mean.

# Getting Started

This project uses [Vite+](https://viteplus.dev/) (`vp`) with bun as its
package manager. To run this application:

```bash
vp install
vp dev
```

After a Dependabot bump rewrites `bun.lock`, run
`bun scripts/restore-lockfile-libc.ts` to put back the `libc` filters bun drops
from Linux binary entries. It copies each from `origin/main`'s lockfile (pass another ref to copy from it instead), or a
`-gnu`/`-musl` name suffix. Without them, bun installs both the glibc and musl
builds on Linux x64.

# Building For Production

To build this application for production:

```bash
vp run build
```

`vp run build` caches the build: a repeat with unchanged sources replays
`dist/` instead of rebuilding. `vp build` always rebuilds.

`vp test` runs tests. `vp install` enables `.vite-hooks/`: pre-commit fixes
staged formatting and lint without type info (`VP_FAST_LINT=1`); pre-push
checks formatting, lint and types, the suppression policy, React Doctor, and affected tests. CI runs
`vp check` and tests on ready PRs (docs-only PRs: size and complexity only); `main` adds React Doctor
and the build.

`scripts/ci-heavy.sh` runs every check on a fresh clone: all that `main` runs, file size and complexity
over the whole tree, and the pass-or-fail [browser checks](docs/browser-checks.md). buildbox
runs it when `main` has changed, checking every 30 minutes, and fast-forwards `release` to the commit that
passed ([NavHur/fleet#454](https://github.com/NavHur/fleet/issues/454)). Never merge into `release`.

A push to `release` deploys the static assets to Cloudflare Workers (`deploy.yml`, `wrangler.jsonc`), so a
merge, a data refresh included, goes live once buildbox has passed it and moved `release`. Only the latest
pending deploy is retained; active deploys finish. A run whose commit is no longer its branch's tip, such as
a rerun of an old run, publishes nothing. For an urgent fix, merge it to `main`, then push that commit to
`release` (`git push origin <sha>:release`); no checks run on that path. A commit that is not on `main`
blocks buildbox's later fast-forwards. Running the Deploy workflow by hand on `main` also works, but leaves
`release` behind: a buildbox run already testing an older commit could then deploy that over it.

## Benchmark Data

The charts ship generated data. One command refreshes all of it:

```bash
bun run refresh-data
```

It runs four scripts in this order and stops at the first that fails, with
that script's exit code:

```bash
bun run import-benchmarks    # src/data/benchmarks.json
bun run import-aa-evals      # src/data/aa-evals.json
bun run import-frontiercode  # src/data/frontiercode.json
bun run build-plans          # plans.json and chart-benchmarks.json
```

Then it prints what changed since `HEAD` (`--base <ref>` picks another
commit): plan value multiples and other plan fields, list prices, scores
whose printed value (to the tenth) changed, cost, tokens or time per task that
moved over 1.5×, frontier entries, model names and labs, and models AA added
or dropped, led by any offer or promotion that ends within a week. A line
under the lists names what they leave to the diff. When nothing but fetch dates moved, it puts the files back, so
the date in the footer is when the data last changed.
`--allow-score-drift` and `--allow-missing-cost` pass through to
`import-benchmarks`, and `--summary <file.md>` saves the summary.

A scheduled agent runs it twice a day (every 12 hours), in this order:

1. Fetch and reset `data-refresh/main` to `origin/main`, then run
   `bun run refresh-data --summary <file>`, followed by any escape-hatch flags
   a maintainer named. The reset matters because `--base` defaults to `HEAD`:
   the summary compares the refreshed tree with `origin/main`, and its file is
   the PR body.
2. If the run failed, open or update the "Data refresh failing" issue with the
   failing step, the tail of its output, the run's UTC time and the
   `origin/main` commit it ran on. Then hand-patch the data from the live
   sources as [`docs/agents/data-refresh.md`](docs/agents/data-refresh.md)
   describes, keeping the last good rows the scripts could not refresh and
   listing them as stale in the PR body, and continue from step 4. Stop only
   where that runbook says to. A failure in any later step (4 to 6) is
   reported the same way: name that step.
3. A clean tree means nothing changed: close any open refresh PR, close the
   failure issue (comment "No data changed" and the run's UTC time, then close
   it), and stop.
4. Otherwise run `TSRS_FAST=1 vp check`, `vp test run`, and `vp run doctor`. If any of them
   fails, the run failed at that check: stop before pushing.
5. Skip the push only when `origin/data-refresh/main` is based on the current
   `origin/main` and the last line of
   `bun scripts/data-changes.ts origin/data-refresh/main` starts "No data
   changed." (the branch already holds this data; an "Only refetched" ending
   still counts). Otherwise commit the regenerated files on `data-refresh/main`
   and force-push (with lease). That output only decides push or skip; it is
   never a PR body, and no step compares PR-body text.
6. Make sure one open draft PR exists for `data-refresh/main`. Create it with
   the step 1 summary as its body if none is open, and after a push set its
   body to that summary. If the push was skipped and a PR is open, leave its
   body alone.
7. Only now, with the checks passed and the PR in place, close the failure
   issue if one is open: comment the run's UTC time and the last line of the
   step 1 summary, then close it.

A maintainer can start a run by asking the agent in its thread to run now, and
names `--allow-score-drift` or `--allow-missing-cost` when it needs one. A
maintainer reviews and merges the PR. Verify fails a `data-refresh/main` PR
that changes any file other than the five generated files in `src/data`:
`aa-evals.json`, `benchmarks.json`, `chart-benchmarks.json`,
`frontiercode.json` and `plans.json` (`scripts/check-refresh-scope.ts`).

[Artificial Analysis](https://artificialanalysis.ai) is the source of the
model list, Intelligence Index scores, list prices and release dates, and the
cost, tokens and time per task for the models it has run. `import-benchmarks`
reads all of them from AA model pages' flight payloads; no API key is needed.
A model page embeds full records only for its own release's variants and a few
dozen others, so the import fetches one page per plan-covered family and joins
them; two pages that read one model differently stop the import. Slopalytics
supplies the catalog and fills missing figures for the same index version.
The Dec 16 Slopalytics snapshot predates [AA v5.1](https://artificialanalysis.ai/methodology/intelligence-benchmarking).
The importer identifies that bundle by source hash and ignores its old index
scores and task figures, including where AA has withdrawn a score. A covered
catalog point AA does not list stops the import; an uncovered one is left out
and logged. A numeric score gap for an uncovered point only warns; a covered
gap stops the import unless accepted as described below. A missing AA score
when slopalytics has one still stops the import. Price disagreements only
warn, since a promo can explain the gap, and AA's list price wins.
When AA says it regraded a benchmark, `--allow-score-drift` turns a gap of up
to 1.5 points into a warning so the refresh can proceed before slopalytics
catches up. Within that same bound, an AA score equal to the one `benchmarks.json`
already ships for the release and effort passes with a warning (slopalytics
lagging a reviewed regrade); that is separate from `--allow-score-drift`, which
governs a new regrade. AA's time per task is decode time, excluding TTFT and
overhead.

The nine Intelligence Index evals (Terminal-Bench 4.1, FrontierCode 2.0 and
seven others) come from the same AA pages. `import-aa-evals` reads each
model's per-eval scores from its record's named fields, resolved against the
catalog (unknown families/efforts are skipped with a log; ambiguous ones stop
the import). A family the catalog has only as `default` takes the website's
row when the site lists it at one effort, and the log names it. Each row's cost
per task is AA's weighted cost for the eval over its Intelligence Index weight,
from the model page. Its tokens per task come from the eval pages
(`/evaluations/<eval>`), which embed exact token counts for the models each
chart shows by default, and its time is those tokens over the model's output
speed. A cost or token count no page carries this run keeps the value
`aa-evals.json` already holds for the same release, and the log counts the rows
that carried one.
Time is recomputed from those tokens at this run's output speed; it keeps its
last value, with the tokens, only when AA gives no speed. The import stops
when its weights or task counts stop matching AA's index totals, when an eval
page fails to load, or when no row has a fresh cost or fresh tokens. A run
with all nine eval pages also stops unless at least one model variant has
counts from every eval and a usable index output token total to check the
weights. When AA gives a key to another release than `benchmarks.json`
lists, the import keeps the listed release's rows and warns. If that happens
to every catalog family, leaving no fresh row but at least one kept row, it
writes the kept rows without the fresh-figure and eval-page coverage checks.

Each script takes cached input for offline runs: `import-benchmarks` accepts
`--bundle <bundle.js>`, and both AA importers accept `--html <page.html>`,
once per cached model page; `import-aa-evals` also takes `--eval-html
<eval>=<page.html>`, once per cached eval page, naming the eval the page was
fetched for (`frontierphysics=frontierphysics.html`). `import-frontiercode` has no flags.

AA's cost, tokens and time per task for the index, from the same model page
`import-aa-evals` reads, win over slopalytics' whenever AA has them; slopalytics supplies the
rest. A model AA lists that the slopalytics catalog lacks takes AA's figures
alone when a plan covers its family (the others are left out and logged), and
when AA publishes a score without a cost the import stops. Price-only
listings can ship before AA scores them. `bun run import-benchmarks -- --allow-missing-cost` writes it with
a null cost instead; the cost chart leaves it out until a source costs it. A
catalog model that neither source costed ships a null cost without a warning.

FrontierCode 2.0 comes from Cognition's own `data.json`, not a reseller.
`build-plans` then keeps only the points some plan covers and writes the
chart's copy.

When a script breaks on a source's new layout, the scheduled agent reads the
source in the browser and hand-patches the data instead:
[`docs/agents/data-refresh.md`](docs/agents/data-refresh.md) maps each source
to the fields it feeds and lists the known failure modes.

The site imports three files without parsing them: `plans.json` and
`chart-benchmarks.json` (parsed by `build-plans` before it writes them) and
`samples.json` (parsed by `measure`), against the schemas in
`src/domain/model.ts`. `src/data/data.test.ts` checks that each is still
exactly what its schema outputs, so a hand edit fails CI rather than the page.

## Effect boundaries

Fallible domain operations return typed Effect failures. Pure calculations
stay pure; the CLI and React/DOM boundaries run the resulting effects.
Scripts decode external data and command arguments with `effect/Schema` and
use the file, process and browser adapters under `scripts/effects/`.
Browser, page and offscreen-render lifetimes are scoped so failure closes
their resources as well as success.

The small theme and pending-view bootstraps run inline before the first paint:
the theme script uses the same theme literals as its Schema, and the
pending-view script builds its parameter list from `DRAWN_PARAMS` in
`src/lib/view.ts`, the source `ViewSearch` decodes. Playwright's serialized callbacks likewise
cannot import modules from Node; native errors from those callbacks become
typed failures at the browser adapter. These are intentional framework
boundaries, not a second error-handling convention for application logic.

## Brand Images

`public/og.png` (the 1200x630 social card) and `public/apple-touch-icon.png`
are generated, not hand-made:

```bash
bun run render-brand-images
```

They are drawn from `card.html` and `touch-icon.html` in `scripts/brand`. The
card names no plan and no price, since the scheduled data refresh could not
redraw it. The icon is `public/favicon.svg` on a shelf, clear of the corners
that iOS rounds off. The script needs Chromium for `playwright-core`
(`bunx playwright-core install chromium`).

## Browser Checks

See [Browser Checks](docs/browser-checks.md) for home page profiling, shared
link and comparison fit checks, refactor screenshots, and paint metrics.

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

### Sofia Sans

The site is set in two widths of
[Sofia Sans](https://github.com/lettersoup/Sofia-Sans), under the SIL Open Font
License (`src/fonts/OFL.txt`). `scripts/cut-font.py` makes both files in
`src/fonts` from the published ones: it keeps the weights and the characters the
page prints. A character outside that set comes from a system font.

`src/lib/typeWidths.ts` holds how wide the letters are, so the plans' names and
prices fit their columns from the first paint. Work the widths out again after
changing either font.

`src/fonts.css` also defines a fallback for each width, a local Arial (or a
metric twin) sized to it, so text barely moves when the web font swaps in.
`size-adjust` is the web font's width divided by Arial's over the page's own text
at that weight, measured at 1000px so hinting cannot round it. The overrides are
Sofia Sans's ascent (900) and descent (300) per 1000 units, divided by
`size-adjust`. Android ships none of these fonts, so there Roboto stands in at
the same sizes. Its text is 1% narrower than the web font's, and its bold text 5
to 6%.

## Linting & Formatting

This project uses oxlint and oxfmt through Vite+, configured in the `lint` and
`fmt` blocks of `vite.config.ts`:

```bash
TSRS_FAST=1 vp lint
vp fmt
TSRS_FAST=1 vp check # format, lint, and type-aware checks together
```

`TSRS_FAST=1` selects the tsrs fast preset used by CI, the pre-push hook,
and the `lint` script.
`vite.config.ts` sets `typeCheck`, so Vite+'s built-in tsrs-lint also reports
TypeScript's compiler errors. There is no separate typecheck command.
`bun run format` runs `vp fmt`; `bun run lint` runs the suppression policy
(`vp run lint:policy`) before `vp lint`. Bare `vp lint` and `vp check` do
not run the suppression policy.

## React Doctor

[react-doctor](https://react.doctor/docs) scans the React code for bugs,
performance problems, and accessibility issues:

```bash
bun run doctor
```

`doctor.config.ts` turns off the score API, share URL, and Socket.dev checks
and makes an error fail the run, test and story files included; the script's
`--no-score` turns off telemetry, so run the script, never bare `react-doctor`.
The pre-push hook runs it, and CI runs it in the Verify job of `verify.yml` on
every push to `main`.
Warnings are fixed at the cause. A false positive or a deliberate design call
gets the narrowest suppression, with its reason beside it and an entry in
`scripts/lint/suppressions-allowlist.json`; `vp run lint:policy` (in `lint`,
the pre-push hook, and the test suite) fails on any suppression without one.
