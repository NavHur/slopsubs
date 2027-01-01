# Glossary

**Model family**: A model as people name it (for example Claude Opus 5.5), covering all of its reasoning efforts. Plans list the families they serve.

**Plan**: A paid subscription tier, such as Claude Ultra, that serves a set of model families up to a usage cap.

**Cap source**: Where a plan's usage cap comes from. Each plan has exactly one: a published credit, an OpenCode Go tier, a reported multiple, weekly credits, a tier ladder, or none, which leaves its cap unmeasured.

**Tier ladder**: A vendor's tiers sold as fixed multiples of a base tier, so one measured tier's cap gives its siblings' caps.

**Reported multiple**: A third party's estimate of how many dollars of API-priced use each dollar of a plan buys in a month. This sets the base allowance before any **family boost**.

**Family boost**: A vendor’s multiplier on the base allowance for one model family, with no announced end date. An offer with a known end date is a **promotion**.

**Compared plan**: A plan in the comparison: it has a column in the **lineup**, a row at the top of the table on `/plans`, and on the charts a **plan line** for each model that has the figures for one. Either the visitor picked it or the page did. There can be none, one, or many.
_Avoid_: Checked plan, selected plan

**Pick**: A plan or a model chosen for the comparison. The page picks the plans for the week, and its picks change with the week, until the visitor picks one, drops one or clears the list. From then on the list is their own, even an empty one. “Pick for me” hands it back to the page. In a link, `plans=auto` says that the page picks. The page never picks models: it opens on the flagships.

**Plan line**: The cost-against-score line a compared plan draws for one model family, at that plan's effective cost per task. A plan draws no line for a family it lists if its cap for that family is unmeasured, or if none of the efforts it serves are shown.

**API line**: The cost-against-score line a model family draws at pay-per-token list prices. It is the baseline every value multiple is measured against. It is dotted, and its markers are hollow: on every chart a hollow marker means an API price and nothing else, and a plan's figure on an estimated cap is half filled.

**Page plot**: Everything the page's charts draw for one view of the URL: the compared plans and the week's families, or the ones that an older link names, their plan lines and API lines, the tasks-per-week and ranked-cost rows, and how each pricing is drawn. Each chart's entry either holds what it draws or says why it is empty, never both. Every chart reads the same one.

**Plan value**: What a plan is worth for each model family it lists: that family's weekly allowance and its value multiple, worked out from the plan's measured samples, its published figures or a named source's estimate. Samples set the size of a cap; how fast each model fills it relative to the others still comes from the reported caps, where there are any.

**Value multiple**: The API-priced dollars a plan buys per subscription dollar for one model family, counting any bundled API credit, at the family's full weekly cap. A family held to a share of the cap keeps this multiple; the share limits only how much a week can use. Below 1, paying per token is cheaper.

**Served effort**: A reasoning effort at or above any minimum and at or below any maximum the plan sets for a model family. Plan lines and plan fit count only served efforts.

**Week**: The work a visitor holds the plans against: which model families, how much of it and, if they set one, on which monthly budget. The amount is in API-priced dollars, or in benchmark tasks at one effort. The page opens on an example week. A plan **holds** a week that its weekly cap pays for, with any bundled API credit.
_Avoid_: Usage (that is what a plan's gauge shows), typical week (nobody has measured one)

**Share**: The part of the week that a model runs, when the visitor uses all the picked models. Links and code call the shares `weights`, and the page scales them to add up to 100%. When any one of the models will do, there are no shares: each plan is weighed on the model it holds most of.

**Weeks covered**: How many weeks like the visitor's a plan's weekly cap pays for, with any bundled API credit. At one or more the plan lasts the week. Under one it runs out, on the day that share of the week ends when the work is spread evenly from Monday.

**Box**: How the page draws a plan whose size is known: as tall as the work it holds in a week on the week's models, which is its weekly cap with any bundled API credit. The week is in it in red, or over its rim when the box is too small. In the table every box has one height, and the red is the part of it that a week takes.

**Lineup**: The compared plans side by side, their boxes to one scale, each over its price and how the week ends in it. A plan that can't be weighed on the week has no box, and says why. Paying per token stands beside them as the same week with no box, or in a line under them on a narrow page.

**Own plan**: The plan the visitor says they pay for. The page says whether to keep it or switch, or why it can't tell, and always puts it among the plans it picks itself.
_Avoid_: Compared plan (any plan in the lineup)

**Price ladder**: What covers a week for the least money at every size of week: paying per token until the first plan pays off, then each plan up to its cap, then nothing. Paying per token can come back between two plans. The ladder counts every plan of a known size, whatever the budget.
_Avoid_: Tier ladder (one vendor's tiers)

**Priced effort**: The reasoning effort a model's tasks are costed at when the week is counted in tasks: the one the visitor chose, or the model's only effort when it has no named ones. A week in API dollars has none.

**Pay per token**: Buying model use at API list prices instead of through a plan. In the UI, “Pay per token” in the list of plans and “API prices” over a chart are one setting, which puts it beside the compared plans and shows API lines.

**Plan-covered family**: A model family that at least one compared plan draws a plan line for. API lines appear only for plan-covered families, so every API line has a plan line to compare against.

**Promotion**: A limited-time offer on one or more model families in a plan, with a known end date. It either discounts a family's token prices or raises its usage. A plan's value counts a promotion while it runs, and a caveat tells the visitor it is temporary. A promotion never ends on its own: once its end date passes, someone confirms the family's new allowance and removes it by hand.

**Usage promotion**: A promotion that multiplies a plan's regular caps, such as Claude's 2x holiday usage. The data keeps the regular caps beside it, so the page can leave it out: in the UI, a checkbox switches the week, the table and every chart between promotional and regular usage. It is on by default. Bundled API credit is not multiplied. A plan sold at a discount has no usage promotion: it is a plan of its own.
_Avoid_: Promo pricing (no price changes)

**Eval**: One of the Artificial Analysis benchmarks that make up its Intelligence Index, such as AA-Briefcase or Terminal-Bench 4.1. Each model at one effort gets a score per eval.
_Avoid_: Benchmark (that word also covers the Intelligence Index itself and FrontierCode)

**Printed score**: A benchmark score as the site and refresh summary show it, to one decimal place even for the AA Briefcase Elo rating. The summary lists a move only when the printed scores differ. The move is the new printed score minus the old one.

**Task figures**: The cost, output tokens and time a model at one effort spends on one task of an eval. Cost is in US dollars, and time excludes tool execution.
_Avoid_: Per-eval stats, chart values

**Carried-forward figure**: A task figure that Artificial Analysis did not publish on this refresh, so the last value read for the same release is kept. Carried tokens are timed at the current output speed when AA gives one; without it, tokens and time keep their last values together. It is normal, not stale: stale data comes only from a refresh step that failed.
_Avoid_: Stale figure

**Release**: The model a family key currently stands for, identified by its name without the effort and its release date. A key has gone to another release only when both differ; a corrected date or a respelled name alone has not.
_Avoid_: Using it for the family (Artificial Analysis calls the family `release.slug`)

**Catalog place**: A model family at one reasoning effort, such as `glm-5-3@max`: the slot one row of the benchmark data fills. Each Artificial Analysis record fills one place, by its family (`release.slug` there) and its named effort. A reasoning record with no named effort fills the family's only reasoning place when the family has exactly one such record and the catalog has exactly one such place, and `default` otherwise.
_Avoid_: Slug (Artificial Analysis moves slugs between releases)

**Pinned model**: A model the visitor has clicked to keep lit on a chart. Several can be pinned at once.

**Pinned point**: The one chart point whose details the visitor has clicked to keep open.

**Held point**: The second point in a held comparison, kept alongside the pinned point through hover and keyboard focus. Shift-click, Shift+Enter or “Compare with…” followed by a tap holds it. A link carries it in `vs`. Closing or moving the pin releases it.

**Change chip**: What a comparison of two points says beside each pair of figures: how the second differs from the first, such as “1.1× pricier”, or “Same”. It names a direction only when the two printed figures differ.

**Preview**: A hover or keyboard focus that singles out a model or point until it ends, without pinning it.

**Faded**: Drawn dimmed because something else is singled out: a pinned or previewed model or point, or, on the value chart while the Pareto frontier is shown, every series line, every point off the frontier, and the tags of models with no point on it. The trade-off chart's gentler fade for options not worth weighing, which also draws them smaller, is a different thing.
