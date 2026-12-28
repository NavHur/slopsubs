---
name: "SlopSubs"
description: "Every AI plan is a box on a shelf, as large as its weekly cap, with your week of work in it."
colors:
  ground: "#ffffff"
  ink: "#1a0e10"
  muted: "#6b4a50"
  box: "#ffb3c4"
  flap: "#f58fa6"
  week: "#f0333c"
  band: "#1a0e10"
  band-muted: "#e3c4ca"
  label: "#ffffff"
  grid: "#ead9dc"
  better: "#0b6b3a"
  worse: "#a3260f"
colors-dark:
  ground: "#1a0d10"
  ink: "#ffffff"
  muted: "#d9b3bb"
  box: "#7a2f43"
  flap: "#5c2131"
  week: "#dc2c38"
  band: "#0a0405"
  band-muted: "#e3c4ca"
  label: "#ffffff"
  grid: "#45272f"
  better: "#7fe3a4"
  worse: "#ff9e8a"
typography:
  plan-name:
    fontFamily: "Sofia Sans Extra Condensed, sans-serif"
    fontSize: "as large as the front of its box takes, up to 268px"
    fontWeight: 1000
    lineHeight: 0.86
  display:
    fontFamily: "Sofia Sans Extra Condensed, sans-serif"
    fontSize: "24px to 128px"
    fontWeight: 1000
    lineHeight: 0.95
    letterSpacing: "-0.01em"
  sentence:
    fontFamily: "Sofia Sans Condensed, sans-serif"
    fontSize: "20px to 32px"
    fontWeight: "500 to 800"
  body:
    fontFamily: "Sofia Sans Condensed, sans-serif"
    fontSize: "15px to 20px"
    fontWeight: 500
rounded:
  control: "0"
components:
  action:
    textDecoration: "underline 2px, 4px on hover"
    fontWeight: 800
  handle:
    textDecoration: "underline 0.11em, 0.2em on hover"
    fontWeight: 800
  check:
    border: "3px"
    size: "22px"
---

# Design system

## The idea

A subscription is a box with its price on it and no word about its size. So the page draws the size. Every plan is a box as large as its weekly cap, the visitor's week lies in it in red, and it stands on a shelf over its price.

**Pink is what a plan holds. Red is the week. A box that is all red is too small.** Everything else follows:

- The first screen is the answer: the cheapest box that holds the week, with the plan's name on its front and its price on a label.
- When no box is large enough, the red of the one that comes closest stands over its rim, and the box's edge is drawn on top of it. A week that costs less per token, or that no plan is for, lies loose with no box around it.
- The other plans stand on shelves below, all drawn to one scale.
- **A dashed edge is an estimated size. A solid edge is a published or measured one.** The charts say it with markers: a half filled one is a plan on an estimated cap, a filled one is a plan on a published or measured cap, and a hollow one is an API price.
- The favicon is a box, and the share card is one on its shelf.

Before you add an element, ask whether the box can say it.

## Order

The page answers first and proves later.

1. **The box** holds the plan's name, the week's words and the slider. Every underlined word changes the week.
2. **The band it stands on** gives the price and says how the week fits. It says that the opening week is an example, and how visitors find the size of their own. Then come the two words about money: the budget and the plan the visitor pays for already, with whether to keep it.
3. **The shelves** hold every plan with a known cap, cheapest first. With a budget set, they leave out the plans over it, except the answer and the plan the visitor pays for. Then come the plans left out, with the reason.
4. **The charts** stand on the ground, one open at a time.
5. **The sources** close the page.

`/plans` is the same shelves as a table: a row for each plan, with its box once for each of ten round sizes of week, up to the first that no box holds. The week's words head it, and that week is a column of its own. A round size within 1% of it makes way for it. Every column is the visitor's own ranking, scaled to that size of week, so the table and the front page can't disagree. The table leaves the budget out, because that page has no word for it.

## Color

The tokens live in `src/styles.css`. Each color has one job.

- **Ground** is the page, white by day and near black at night.
- **Ink** is text, edges and shelves.
- **Box** is a plan's cap, and **flap** the open top of the answer's box.
- **Week** is the visitor's work. Nothing else is red but a worse figure in a comparison, which also says so in words.
- **Band** is what the answer stands on, the charts' names and the sources. It is dark in both themes.
- **Label** is what hangs on a band: a price, or the open chart's name. It is white in both themes.
- **Grid** divides things and carries no meaning, so it may be faint.
- **Better and worse** color a compared figure, which also says so in words.

Each region is a class that sets `--bg`, `--fg` and `--muted` for what is inside it: `.ground`, `.band`, `.label`, `.boxed`, `.week`, and `.plank`, the ground and its ink the other way around, which marks the answer among other plans. A component never asks which region it is in. On the box and on the week, text is only ever ink.

Pink against red is 2.4:1, too little to tell a level by. So the level also has ink marks on the box's walls, the red squares on the shelves have ink edges, and words beside them say how the week ends.

The chart's line colors are in `src/lib/families.ts`, one per model. Color is the model and marker shape is the plan. A model keeps its own color unless a shown model before it in dataset order has that color; then it takes the first color no shown model uses. Past twelve shown models colors repeat, and the names at the line ends tell them apart.

`src/styles.test.ts` holds text to 4.5:1 in every region and both themes.

## Type

[Sofia Sans](https://github.com/lettersoup/Sofia-Sans) comes in widths, and the site uses its two narrow ones. A narrow letter is a tall one in the same room, which is what a name on a box and a price on a label need.

- **Extra Condensed at 1000**, its heaviest, sets names, prices and headings (`display`).
- **Condensed from 500 to 800** sets everything else.

A plan's name is as large as its box is wide and tall: one line on a wide screen, two on a phone, split where the longer part comes out shortest. A long price shrinks to fit its label. Its cents are small and raised, and an amount with more decimals stays whole, because raised digits read as cents. `src/lib/typeWidths.ts` holds the letters' widths, so both are right in the prerendered page and a plan added tomorrow needs no setting of its own.

No text is smaller than 15 px. Figures in columns use tabular numbers.

## Parts

- **Handle** (`handle`): a word in a sentence that changes it. It is a real button, select or field.
- **Action** (`action`): words that do something, or lead to a source. There are no filled buttons.
- **Answer's box** (`src/components/week/AnswerBox.tsx`): the name, the week and its level. The amount is a field as large as a price.
- **Slider** (`src/components/week/AmountSlider.tsx`): a native slider on a log scale, with a tick wherever the answer changes. Its scale holds still while it is dragged. A finger's pick waits until the finger lifts or moves along the slider, so a swipe that scrolls the page leaves the week alone.
- **Band and label** (`src/components/week/AnswerPlank.tsx`): the price, and what work costs in a box used in full. The label hangs over the band's lower edge where there is room. In a short window the box is lower, so the price still shows.
- **Week's help** (`src/components/week/WeekHelp.tsx`): one line that opens on how to find out what a week costs at API prices.
- **Shelves** (`src/components/week/Shelves.tsx`, sized by `src/lib/shelf.ts`): boxes at one scale by area. They hold still while the week grows, and the red square in each grows. A new shelf starts at $50, at $150 and wherever one is full. A phone gives each box a shelf of its own, with its words beside it. Pressing a box opens what its size rests on, under its shelf.
- **Marks**: the answer's words are on ink, and the plan the visitor pays for is on pink. Both also say why.
- **Table** (`src/components/plans/PlansTable.tsx`): narrow screens show fewer sizes of week, and always the visitor's own. A column's size links to the front page with that week in the box.
- **Plan list** (`src/components/picker/PlanPicker.tsx`): one line per plan where it fits, so the list stays quieter than the answer. Each multiple carries the charts' mark for how its cap is known, and the key above the list names the marks. A vendor's heading links the page that prices its plans once. A plan links its own when the vendor prices its plans on several pages.

Regions are full-width, flat and meet at a hard edge. Content keeps to one column of at most 105rem. Edges are 3 px on a phone and 4 px on a wide screen, and shelves 9 px and 12 px. There are no cards, pills, soft shadows, rounded corners or icons, and a gradient only ever draws a hard edge.

High contrast themes drop backgrounds. The `forced-colors` rules in `src/styles.css` draw the level as a line, the red squares and marks in the system's highlight color, and the band by its edges. They also drop the browser's plates behind the largest words and the underlined ones, which would cover an edge or a line.

## Charts

Four charts share one plot, one set of markers and one card for a point's details. The sentence above a chart says what it draws and holds the choices: the benchmark, the plans and the models. The lists open beside the chart on a wide window and over the page on a phone.

A model name stands at the end of its line, and pressing it keeps that model lit. A model picked but not drawn is named under the chart, with the reason.

A point takes every press that is nearer to it than to any other, so one in a crowd can still be picked. Its card docks in a corner of the plot, clear of the point. On a phone the card would cover the plot, so a pinned one sits under it.

Downloaded images use the same colors and font, with a title in place of the sentence and no links. Every screen downloads the same image, so a chart lays out by its own width (`layout.compact`), never by the window's.

## Keyboard

What has the focus stands in a 4 px ring of its region's ink. The ring is inside the edge of anything with a ground of its own, so it never lies on a region where its color is lost. A chart's point has a circle round it instead, which stays solid when the point would fade, and a model's name at the end of its line is underlined. A heading that only screen readers find gives its ring to what it heads, so "Chart the 3 cheapest" rings the chart's sentence. Going to the site's other page puts the focus on its title, and going back puts it on the link the visitor left through.

No press leaves the focus on nothing or out of sight:

- A button with nothing left to do stays in reach and says so with `aria-disabled`. Turning `disabled` while it is pressed would drop the focus.
- A card that closes gives the focus back to its point and scrolls that into view. A list gives the focus back to the word that opened it.
- A card that only previews a point goes when the focus leaves that point. It names its sources, and links them once it is pinned.

The mouse and the focus can be on different points. The card shows the one reached last, and docks clear of the one that has the focus. While the focus is in a card, the mouse doesn't change it.

## Motion

Only the red moves. When the week changes, its level and its squares go to their new size in a third of a second. With reduced motion they jump, and a shared link opens with them in place. Nothing plays by itself.

## Screen readers

A screen reader hears the week and its answer once the week holds still. `Announced` (`src/components/week/Announced.tsx`) waits, so dragging the slider doesn't read out every step. In the table, each plan's name comes with how its cap is known.

## When something doesn't load

A shared link's view stays hidden until it is drawn, and so does the header's link to the other page, which would lose that view until then. If its scripts haven't come after 10 seconds, the example week shows, with a note that this isn't the link's own. Without JavaScript, a note says the page can only show the example.

## Words

- A plan holds a week, with room to spare, or it runs out on a day.
- "About", "around" and "just about" mean an estimated cap. Don't use them for anything else.
- An amount in a sentence keeps both its cents: "$3.90 a month". Charts and their cards trim them.
- Name a control for what it does, and to what: "Chart the 3 cheapest that hold the week".
- The opening week is an example. Never call it typical: nobody has measured that.
- Sentence case and plain words. No labels above headings, and no slogans.
