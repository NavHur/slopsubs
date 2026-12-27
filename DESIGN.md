---
name: "SlopSubs"
description: "A plan's name set across the week in ink that runs out."
colors:
  ground: "#a59ff2"
  stripe: "#9a93ea"
  segment: "#8f87e4"
  ink: "#17113b"
  band: "#17113b"
  band-soft: "#cfc8ff"
  lime: "#d8f53d"
  on-lime: "#17113b"
  paper: "#f4f2ff"
  paper-muted: "#544b86"
  grid: "#d8d3fb"
  better: "#0b6b3a"
  worse: "#a3260f"
colors-dark:
  ground: "#241a57"
  stripe: "#2c2166"
  segment: "#3b2f80"
  text: "#efecff"
  ink: "#b9b2ff"
  band: "#0e0828"
  band-soft: "#cfc8ff"
  lime: "#d8f53d"
  on-lime: "#17113b"
  paper: "#150d38"
  paper-muted: "#b3abe0"
  grid: "#33286e"
  better: "#7fe3a4"
  worse: "#ff9e8a"
typography:
  plan-name:
    fontFamily: "Anybody, sans-serif"
    fontSize: "as large as fits the week"
    fontWeight: 900
    fontStretch: "50% to 150%, so every name spans the week"
  headline:
    fontFamily: "Anybody, sans-serif"
    fontSize: "18px to 28px"
    fontWeight: 900
    fontStretch: "110% to 120%"
  sentence:
    fontFamily: "Anybody, sans-serif"
    fontSize: "17px to 30px"
    fontWeight: 700
  body:
    fontFamily: "Anybody, sans-serif"
    fontSize: "15px to 18px"
    fontWeight: 500
rounded:
  control: "0"
components:
  action:
    textDecoration: "underline 2px, 4px on hover"
    fontWeight: 700
  handle:
    textDecoration: "underline 0.12em"
    fontWeight: 900
  check:
    border: "2px"
    size: "20px"
---

# Design system

## The idea

A subscription runs out. So the page takes a week, Monday to Sunday, and sets each plan's name across it. The letters are solid as far as the plan's cap reaches and hollow after that.

**Solid means covered. Hollow means not covered.** Everything else follows:

- The wordmark is solid, then hollow.
- The open chart's tab is solid, and the others are hollow.
- On every chart a hollow marker is an API price, a filled one is a plan on a published or measured cap, and a half filled one is a plan on an estimated cap.
- **A line marks where the ink stops.** It slants when the cap is an estimate and stands straight when it is published or measured. The strip's edges follow the same rule, and the half filled marker has the same slant.

A hollow word's outline is a fixed share of its size (`hollow` in `src/styles.css`), so small type stays open.

Before you add an element, ask whether the ink can say it.

## Order

The page answers first and proves later.

1. **The question** is one sentence. The words that change it are underlined.
2. **The strip** says which plan covers a week of any size for the least money. Its handle is the week's size.
3. **The band** holds the answer: the plan's name, then a sentence.
4. **The other plans** follow, cheapest first, two columns where they fit. Then the plans left out, with the reason.
5. **The charts** stand on paper, one open at a time.

## Color

The tokens live in `src/styles.css`. Each color has one job.

- **Ground** is the page. It is the iris of SlopSubs' region on [pnav.dev](https://pnav.dev), so a visitor arrives on the color they left.
- **Ink** is text, and a plan's name on the ground.
- **Band** is the answer, and only the answer.
- **Lime** is the answer's ink: the winning plan's name in the band and its block in the strip. Nothing else is lime except selected text.
- **Paper** is where charts are drawn. The line colors need a quieter ground than iris.
- **Stripe, segment and grid** divide things. They carry no meaning, so they may be faint.
- **Better and worse** color a compared figure, which also says so in words.

`.band` and `.paper` set `--bg`, `--fg`, `--ink` and `--muted` for what is inside them, so a component never asks which region it is in.

The chart's line colors are in `src/lib/families.ts`, one per model. Color is the model and marker shape is the plan. A model keeps its own color unless a shown model before it in dataset order has that color; then it takes the first color no shown model uses. Past twelve shown models colors repeat, and the names at the line ends tell them apart.

`src/styles.test.ts` holds text to 4.5:1 in both themes. Lime against the light ground and the segments against the ground are too close to tell apart by color, so the strip's blocks have 2 px edges.

## Type

[Anybody](https://github.com/Etcetera-Type-Co/Anybody) is the only typeface. It is a variable font that stretches from half its normal width to one and a half times it, which is what lets both "Claude Pro" and "Google AI Pro ($4.99 deal)" span the same week.

A name first takes the width that fits. Only a name too long for the narrowest letters is set smaller, and only one too short for the widest is spread. `src/lib/nameFit.ts` decides, so a plan added tomorrow needs no setting of its own. Model names beside a chart narrow the same way.

The question breaks between phrases, never inside one that fits. On a phone each phrase has its own line, so the words stay put when the typeface arrives.

Figures in columns use tabular numbers.

## Parts

- **Handle** (`handle`): a word in a sentence that changes it. It is a real button, select or field.
- **Action** (`action`): words that do something, or lead to a source. There are no filled buttons.
- **Strip** (`src/components/week/PriceStrip.tsx`): blocks from the smallest week to the largest on a log scale, each the plan that covers those weeks for the least money. The first tick names the scale ("$1 a week", or "$1/wk" on a phone), a block says its plan and price a month where both fit and the price alone where only that does, and the weeks past every cap say "No plan". The blocks come from every plan, so they and the scale stay put when the budget changes, and only what the budget pays for is inked. A block over it is hollow, like "No plan", and keeps its words. This week's own block needs none when it is inked, because the answer names the plan. Words make way for the handle: they fit in the part of their block it leaves free, or they go. Paying per token is inked up to the week that costs the whole budget, and hollow from there to where the first plan pays off. It is a native slider.
- **Lane** (`src/components/week/PlanLane.tsx`): one plan's week. It opens to say what the cap rests on.
- **Days** (`src/components/week/WeekDays.tsx`): written out above the answer from 64rem up, single letters everywhere else.
- **Plan list** (`src/components/picker/PlanPicker.tsx`): one line per plan where it fits, so the list stays quieter than the answer. Each multiple carries the charts' mark for how its cap is known, and the key above the list names the marks. A vendor's heading links the page that prices its plans once. A plan links its own when the vendor prices its plans on several pages.
- **Region** (`.band`, `.paper`): a full-width flat color. Regions meet at a hard edge. Content keeps to one column of at most 105rem.

There are no cards, pills, shadows, gradients, rounded corners or icons. Rules are 2 px.

High contrast themes drop backgrounds and text strokes. The `forced-colors` rules in `src/styles.css` keep solid and hollow apart there, and the strip's edges drawn.

## Charts

Four charts share one plot, one set of markers and one card for a point's details. The sentence above a chart says what it draws and holds the choices: the benchmark, the plans and the models. The lists open beside the chart on a wide window and over the page on a phone.

A model name stands at the end of its line, and pressing it keeps that model lit. A model picked but not drawn is named under the chart, with the reason.

A point takes every press that is nearer to it than to any other, so one in a crowd can still be picked. Its card docks in a corner of the plot, clear of the point. On a phone the card would cover the plot, so a pinned one sits under it.

Downloaded images use the same colors and font, with a title in place of the sentence and no links. Every screen downloads the same image, so a chart lays out by its own width (`layout.compact`), never by the window's.

## Keyboard

What has the focus stands in a 3 px ring of its region's ink. A chart's point has a circle round it instead, which stays solid when the point would fade, and a model's name at the end of its line is underlined. A heading that only screen readers find gives its ring to what it heads, so "Chart the 3 cheapest" rings the chart's sentence.

No press leaves the focus on nothing or out of sight:

- A button with nothing left to do stays in reach and says so with `aria-disabled`. Turning `disabled` while it is pressed would drop the focus.
- A card that closes gives the focus back to its point and scrolls that into view. A list gives the focus back to the word that opened it.
- A card that only previews a point goes when the focus leaves that point. It names its sources, and links them once it is pinned.

The mouse and the focus can be on different points. The card shows the one reached last, and docks clear of the one that has the focus. While the focus is in a card, the mouse doesn't change it.

## Motion

Only the ink moves. When the week changes, each plan's ink slides to where it now stops. With reduced motion it jumps. Nothing plays by itself.

## Words

- Say what covers the week, what it costs, and when the others run out. Use a number, a day or a name.
- "About", "around" and "just about" mean an estimated cap. Don't use them for anything else.
- An amount in a sentence keeps both its cents: "$3.90 a month". Charts and their cards trim them.
- Name a control for what it does, and to what: "Chart the 3 cheapest that cover the week".
- The opening week is an example. Never call it typical: nobody has measured that.
- Sentence case and plain words. No labels above headings, and no slogans.
