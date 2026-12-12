# Browser recipes for [data refresh](data-refresh.md)

Open each page with `preview_open` (`open: false`) in a tab of your own, read
it with `preview_evaluate`, and close the tab with `t3_preview_close` before
you move on.

## AA model page

`https://artificialanalysis.ai/models/<family>`: a family is AA's release
slug, which is also its page's slug (`gemini-4-neon-high` lives at
`/models/gemini-4-neon`).
Never open a model's `id` instead: AA can hand a slug to another release
(`/models/step-5` is Step 5 since 2026-11-30; Step 5 Preview moved to
`/models/step-5-preview`) or redirect it. The page embeds full records only
for its own release's variants and AA's default chart models, about thirty in
all, which is why every covered family needs its own page. A model in the
default selection gets a page of default models only, which is normal.
Records sit in the Next.js flight payload
(`self.__next_f`), not in the DOM:

```js
(() => {
  const flight = self.__next_f.filter((c) => c[0] === 1).map((c) => c[1]).join("");
  const out = [];
  for (const m of flight.matchAll(/\{"id":"[0-9a-f-]{36}","slug":"/g)) {
    let depth = 0, i = m.index, inStr = false;
    for (; i < flight.length; i++) {
      const ch = flight[i];
      if (inStr) { if (ch === "\\") i++; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true; else if (ch === "{") depth++; else if (ch === "}" && --depth === 0) break;
    }
    const r = JSON.parse(flight.slice(m.index, i + 1));
    if (!("intelligenceIndex" in r)) continue;
    out.push({
      slug: r.slug, name: r.name, release: r.release?.slug,
      effort: r.effort?.slug ?? (r.isReasoning ? null : "none"),
      releaseDate: r.releaseDate, index: r.intelligenceIndex,
      priceIn: r.price1mInputTokens, priceOut: r.price1mOutputTokens,
      costPerTask: r.intelligenceIndexCostPerTask?.cost?.total ?? null,
      tokensPerTask: r.intelligenceIndexOutputTokensPerTask?.output ?? null,
      secondsPerTask: r.intelligenceIndexTimePerTask ?? null,
      evals: {
        "aa-briefcase": r.briefcaseBreakdown?.overall?.elo,
        "automationbench-aa": r.automationBenchPartialScore,
        "terminalbench-4-1": r.terminalBench41,
        "frontiercode-2-0": r.frontierCode20,
        omniscience: r.omniscience,
        "gdp-pdf": r.gdpPdfAllPass,
        "hle-diamond": r.hleDiamond,
        "critpt-v2-hard": r.critptAgenticHard,
        "terminal-bench-science": r.terminalBenchScience,
      },
    });
  }
  return out.filter((r) => r.release === "FAMILY_ID");
})()
```

Match a record to our rows:

- `release` is our `family`, and with the effort below it picks the record;
  the record's `slug` becomes our `benchmarks.json` `id`. A record of another
  release never fills a row, even when its slug equals the row's `id`.
- `effort` is `effort.slug` (`low` … `persistent`); `none` means the model does not
  reason. A null effort is a reasoning model with no named effort. It fills
  the family's one reasoning row when it is the family's only reasoning
  record and our rows have exactly one reasoning row for the family, whatever
  that row's effort; otherwise it fills `default`. Both importers apply this
  rule through `aa-model-pages.ts`, so hand-patch by it too.
- AA's display name carries the effort: "GLM-5.3 (Max)",
  "Claude Opus 5.5 (Max, Default Fallback)". The slug ends in `-<effort>`,
  except at the family's default effort, where it is bare.

Likely to move: the field names (they replaced an `intelligenceIndexEvaluations`
array during the week of 2026-11-10), which models a page embeds, and the
`{"id":…,"slug":…` record opening. The flight payload itself has held through
several redesigns.

## slopalytics

The catalog is a literal in the site's JS bundle, not JSON. On
`https://slopalytics.com`:

```js
(async () => {
  const src = [...document.scripts].map((s) => s.src).find((s) => /\/assets\/index-[\w-]+\.js/.test(s));
  const js = await (await fetch(src)).text();
  const at = js.search(/=\{fetchedAt:/);
  const i = js.indexOf("id:`FAMILY_ID`", at);
  return { fetchedAt: js.slice(at, at + 60), row: js.slice(i, i + 600) };
})()
```

Fields are JS object syntax with template-string values (`` id:`glm-5-3` ``,
`open:!0` for true). `intelligence`, `cost`, `tokens` and `time` are the
names `benchmarks.json` calls `score`, `costPerTaskUsd`, `tokensPerTask` and
`secondsPerTask`. The frontier block is the first literal opening `{"<family>":{tier:`.
slopalytics refreshes from AA itself and lags it (its `fetchedAt` read
2026-11-10 on 2026-11-17), so where the two disagree, AA wins.

## FrontierCode

Navigate straight to the JSON URL and run
`JSON.parse(document.body.innerText).data["<Cognition model name>"]`. It is
plain JSON and the most stable of the four sources.
