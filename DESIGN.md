---
name: "SlopSubs"
description: "An AI plan is a box as tall as the work it holds in a week, with your week in it. You pick which plans stand side by side."
colors:
  ground: "#ffffff"
  ink: "#1a0e10"
  muted: "#6b4a50"
  box: "#ffb3c4"
  flap: "#f58fa6"
  week: "#f0333c"
  band: "#1a0e10"
  band-muted: "#e3c4ca"
  picked: "#ffb3c4"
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
  picked: "#ffb3c4"
  label: "#ffffff"
  grid: "#45272f"
  better: "#7fe3a4"
  worse: "#ff9e8a"
typography:
  plan-name:
    fontFamily: "Sofia Sans Extra Condensed, sans-serif"
    fontSize: "one size for all the compared plans, up to 97px"
    fontWeight: 1000
    lineHeight: 0.86
  display:
    fontFamily: "Sofia Sans Extra Condensed, sans-serif"
    fontSize: "20px to 92px"
    fontWeight: 1000
    lineHeight: 0.95
    letterSpacing: "-0.01em"
  control:
    fontFamily: "Sofia Sans Condensed, sans-serif"
    fontSize: "17px, 19px in a phone's list"
    fontWeight: 800
  body:
    fontFamily: "Sofia Sans Condensed, sans-serif"
    fontSize: "15px to 24px"
    fontWeight: "500 to 800"
rounded:
  control: "0"
components:
  toggle:
    border: "3px; 1px while faint in a phone's list or unpicked in the wide list of models; none while unpicked in a brand's row of prices, or while \"I pay for this\" is off"
    minHeight: "34px, 44px for a finger, 48px in a phone's list"
    picked: "filled"
  boxed-select:
    border: "3px"
    minHeight: "the toggle's"
  boxed-word:
    border: "0.07em, at least 3px"
  entry-box:
    border: "3px"
    minHeight: "the toggle's"
  solid:
    minHeight: "48px, 56px at the bottom of a phone's screen"
    fontSize: "20px, down to 17px there"
    fontWeight: 800
  action:
    textDecoration: "underline 2px, 4px on hover"
    fontWeight: 800
  check:
    border: "3px"
    size: "22px"
---

# Design system

## The idea

A subscription is a box with its price on it and no word about its size. So the page draws the size. A plan is a box as tall as the work it holds in a week, the visitor's week stands in it in red, and its price is under it. A plan whose size nobody knows has no box, and the page says so.

**Pink is what a plan holds. Red is the week. A box that the red runs over is too small.** Everything else follows:

- The compared plans stand side by side, to one scale, so two boxes can be compared by eye.
- When a box is too small, the red stands over its rim, and the box's edge is drawn on top of it. Paying per token is the same week with no box around it.
- The title says what the boxes show: which of them holds the week for the least money, that none does, or that paying per token costs less. When a plan that isn't compared does better, the page names it and offers to add it.
- **A dashed edge is an estimated size. A solid edge is a published or measured one.** The charts say it with markers: a half filled one is a plan on an estimated cap, a filled one is a plan on a published or measured cap, and a hollow one is an API price.
- The favicon is a box, and the share card is one on its shelf.

Before you add an element, ask whether the box can say it.

## Choosing

People come here to compare plans that they have in mind, on models that they use. So what is picked is in sight and can be changed where it stands, and everything else is one press away. The first screen holds the week, the answer and the boxes, and no list.

- The week and its picked models stand in a strip over the answer. The strip names the first ten picked models, each of which can be dropped there, and counts any past ten. "Choose models" opens the list, where any picked model can be dropped. "Add a plan" stands beside the boxes, and over the charts are "Choose plans" and "Choose models". From 64rem on, a list opens in a panel at the right. The page makes room for it, so the boxes stay in sight and change with each press. On a narrower window two buttons stay at the bottom, "Choose plans" and "Choose models", each with how many are picked. They open the same lists over the whole screen.
- In a list, every plan and every model is a button of its own, filled while it is on. Never put them in a menu. A brand is one row, with its plans' prices as the buttons. A plan's full name shows when the mouse or the focus is on it and while it is picked, and always in a phone's list.
- A plan that isn't picked is faint when it can't do much for the week: it doesn't run the models, they have no cost at the week's effort, it costs more than the budget, or nobody knows its size. A week that can't be priced tells only the last two. In a brand's row on a wide window a faint price also has a dotted underline. The plan can still be picked, and a line over the list says what faint means. While two to eight plans lack none of that, a button beside that line compares just those, and keeps the plan that the visitor pays for if it is compared already.
- With two or more models picked, a pair of buttons says how they run the week. Either any one of them will do, and each plan is weighed on the one it holds most of, or the visitor uses them all and gives each a share. In a week of tasks a picked model can have no cost at the week's effort. If any one will do, the week counts on the others and a note names those left out. If the visitor uses them all, or none of them has a cost, there is no answer, and the page says which lack one.
- The frontier models are always in the list. The others wait behind a button that says how many there are, with a field that finds one of them by its name or its lab's. When the words fit a frontier model too, a line names it and says that it is listed above. A model picked from the longer list stays in sight while that list is closed.
- Until the visitor picks, the page does: the cheapest plan that holds the week, or the one that comes closest, and beside it up to two others. Of each other vendor the page looks at the plan nearest in price, and takes the two that hold most (of two that hold the same, the cheaper). When fewer than two other vendors can run the week, the nearest prices left fill up, the answer's own vendor included. With a budget, those two cost no more than it, but the answer can be over it: the cheapest plan that holds the week when none within the budget does. The plan the visitor pays for always joins them. The first press on a plan makes the list the visitor's own: it adds that plan to the page's picks, or takes it out of them. "Pick for me" gives the picking back. A link from before the choices were shared that sets the charts and names no plans doesn't follow the page's picks: it opens on the three headline plans that it drew then (`DEFAULT_PLANS`).
- "Clear" empties a list, for a visitor who comes with a few plans or models in mind. The list then stays empty until the visitor presses something in it. The button stays too, so that the keyboard focus isn't lost.
- The picked plans and models are the same everywhere: in the boxes, in the table and on the charts. No part of the page has a list of its own. The one exception is an older link, which can draw other models on its charts (see [Charts](#charts)).
- What can be done with one plan is under its box: swap it for another, take it out, say "I pay for this" or add one of its models. "Swap" opens the list of plans, and the next plan pressed takes its place. A phone has no room for "Swap", and its list does the same in two presses. Adding a model is offered when the plan runs none of the picked models, or when it can't be weighed on them and runs another to try. A shared week never offers it.

## Order

1. **The strip** holds the week and the models that run it. It comes first, because everything else is weighed against it. It opens as an example, says so, and says how visitors find the size of their own.
2. **The title** gives the answer for the compared plans. The lines under it say what that rests on and, when the page can tell, whether to keep the plan that the visitor pays for.
3. **The boxes** stand on a band, cheapest first. Under each are its price, how the week ends in it, how much work it holds and any promotion. After the last stands "Add a plan". A plan that can't be weighed says why there.
4. **The notes** say in one line how to read the boxes, and open on what their sizes rest on: the sources, and what each plan charges for $100 of work.
5. **The charts** stand on the ground, one open at a time.
6. **The sources** of the data close the page.

`/plans` has the same strip over a table, and "Choose plans" opens the same list. Its rows are the compared plans, then every other plan that can be sized for the week and costs no more than the budget, and the plan that the visitor pays for. The plans it leaves out are named under it, with the reason.

Each row draws its plan's box once for every size of week: the visitor's own, and ten round ones, up to the first that no box in the table holds, or 1,000 if that is larger. A round size within 1% of the visitor's week makes way for it. Every column is the visitor's own ranking, scaled to that size of week, so a plan holds as much here as on the front page.

The table marks what covers each week for the least money, out of every plan within the budget, while the front page's title answers for the compared ones. So they can name different plans, and then the line under the title names the cheaper one too.

## Color

The tokens live in `src/styles.css`. Each color has one job.

- **Ground** is the page, white by day and near black at night.
- **Ink** is text and edges.
- **Box** is a plan's cap, and **flap** the open top of its box. A plan picked on a band has the box's daytime pink in both themes.
- **Week** is the visitor's work: the red in the boxes, and the strip that sets its size and its models. Nothing else is red but a worse figure in a comparison, which also says so in words.
- **Band** is what the boxes stand on, and it holds the list of plans, the charts' names and the sources. It is dark in both themes.
- **Label** is what hangs on a band: the price that the answer names, the open chart's name, or "Done" in a list. It is white in both themes.
- **Grid** divides things and carries no meaning, so it may be faint.
- **Better and worse** color a compared figure, which also says so in words.

Each region is a class that sets `--bg`, `--fg` and `--muted` for what is inside it: `.ground`, `.band`, `.label`, `.boxed`, `.week`, and `.plank`, the ground and its ink the other way around, which marks the cheapest box in the table. A component never asks which region it is in. On the box and on the week, text is only ever ink.

Pink against red is 2.4:1 by day and 1.9:1 at night, too little to tell a level by. So the words under each box say how much of it is to spare, or on which day the week runs out.

The charts' colors are in `src/lib/families.ts`, one per model. On the two charts that draw lines, a marker's shape is the plan: a circle is an API price, and the plans take five other shapes in turn. A model keeps its own color unless a shown model before it in dataset order has that color; then it takes the first color no shown model uses. Past twelve shown models colors repeat, and the models' names tell them apart.

`src/styles.test.ts` holds text to 4.5:1 in every region and both themes.

## Type

[Sofia Sans](https://github.com/lettersoup/Sofia-Sans) comes in widths, and the site uses its two narrow ones. A narrow letter is a tall one in the same room, which is what a name on a box and a price under it need.

- **Extra Condensed at 1000**, its heaviest, sets names, prices and headings (`display`).
- **Condensed from 500 to 800** sets everything else.

The compared plans' names share one size, at which the widest word among them fits its box. Their prices share one in the same way. Where paying per token has a column, its name and price count too. So no name breaks inside a word, and none looks more important than its neighbor. A name stands in its box where it fits, else in the part of the week that rises over the box, else over both, so no edge crosses it. Cents are small and raised, and an amount with more decimals stays whole, because raised digits read as cents. `src/lib/typeWidths.ts` holds the letters' widths, so all of this is right in the prerendered page, and a plan added tomorrow needs no setting of its own.

No text is smaller than 15 px. Figures in columns use tabular numbers.

## Parts

The choices are in `src/choose.css` and `src/components/choose/`:

- **Toggle** (`Toggle.tsx`): a plan, a model or a switch that is on or off. It says so with `aria-pressed`. In a **pair** (`toggle-pair`) one of the two is always on. "I pay for this", under a box, is the exception to the edge: while off it is underlined words, so that it doesn't outshine the plan, and while on it is filled.
- **Boxed select** (`BoxedSelect.tsx`) and **entry box** (`entry-box`): native fields with the toggle's edge and height. The menu opens in the system's colors.
- **Boxed word** (`boxed-word`): a native select in a sentence, drawn as a box round the word it shows. It is the benchmark in a chart's sentence.
- **Strip** (`Strip.tsx`): the week's board and its picked models (`WeekModels.tsx`), over the answer.
- **List** (`ListDialog.tsx`): the board of plans or of models, in a panel at the right or over a phone's screen. `useLists.ts` keeps which one is open, and which plan it swaps.
- **Week's board** (`WeekBoard.tsx`): the amount is a field as large as its line allows, over the slider.
- **Slider** (`src/components/week/AmountSlider.tsx`): a native slider on a log scale, with a tick wherever the cheapest way to cover the week changes, be it a plan or paying per token. The ticks count every plan of a known size, whatever is picked and whatever the budget. Its scale holds still while it is dragged. A finger's pick waits until the finger lifts or moves along the slider, so a swipe that scrolls the page leaves the week alone.

The boxes are in `src/lineup.css` and `src/components/lineup/`:

- **Lineup** (`Lineup.tsx`, sized by `src/lib/lineup.ts`): the tallest thing in it is the largest box, or the week when no box holds it. Each column is as tall as whatever stands in it, so nothing rises over the answer. It has room for two columns on a small phone and seven on the widest screen. More take another row, and the rows are kept about as long as each other. Where paying per token has no room for a column, a line under the boxes says what it costs.
- **Price** (`PriceTag.tsx`): on a label when the answer names it. That is the cheapest compared plan that holds the week, paying per token when that costs less, or the plan that comes closest when no plan at all holds it.
- **Size sources** (`SizeSources.tsx`): one line that opens on what each compared plan's size rests on.
- **Add a plan** (`AddColumn.tsx`): an empty outline after the last box, which opens the list of plans. A window without room for it has "Choose plans" at the bottom.

The rest:

- **Solid button** (`solid`): the two buttons at the bottom of a phone's screen, and "Done" in a list.
- **Action** (`action`): underlined words that do something once, or lead somewhere. A choice that stays as the visitor leaves it has an edge instead, and so has "Add Claude Max", which presses that plan's toggle. The one exception is "I pay for this" while off, which is drawn as these words are.
- **Table** (`src/components/plans/PlansTable.tsx`): narrow screens show fewer sizes of week, and always the visitor's own. What covers a week for the least money, a box or paying per token, is on ink, and a screen reader hears that it is the cheapest. The name of the plan the visitor pays for is on pink, with "You pay for this" under it. A column's size links to the front page with that week.

Regions are flat and meet at a hard edge. Content keeps to at most 105rem. A box's edges are 3 px, 4 px from 48rem on, and 2 px in the table. There are no cards, pills, soft shadows, rounded corners or icons, and a gradient only ever draws a hard edge.

High contrast themes drop backgrounds. The `forced-colors` rules at the end of each style sheet draw the week as an outline, fill what is picked with the system's highlight color, and set the band off by its edges. They also drop the browser's plates behind the largest words and digits, which would cover an edge or a line.

## Charts

Four charts draw the compared plans and the week's models. Cost vs score and the 3D chart share their markers and one card for a point's details. Tasks per week and cost per task have a row for each model on a plan, with a dot for each effort. A row ends in its range, or in the figure of the dot that is singled out. The sentence above a chart says what it draws, and the word in a box changes the benchmark.

A link made before the choices were shared can draw other models than its week's. The chart then says so, beside a button that draws the week's.

A model's name stands at the end of its line, or in a legend under the chart where it has no room or the labels are off. Pressing it keeps that model lit. The sentence counts only the plans and models that have a line. Any other that is picked is named under the chart, with the reason. While nothing has a line, the chart says why, and the sentence only says what the chart is about.

In the 24 px square round a point, every press that is nearer to it than to any other is its own, so one in a crowd can still be picked. Its card docks in a corner of the plot, clear of the point. On a phone the card would cover the plot, so a pinned one sits under it.

Downloaded images use the same colors and font, with a title in place of the sentence and no links. Every screen downloads the same image, so a chart lays out by its own width (`layout.compact`), never by the window's.

## Interaction

[`docs/interaction.md`](docs/interaction.md) says how the keyboard, motion, screen readers and a page that only partly loads behave.

## Words

- A plan holds a week, with room to spare, or it runs out on a day.
- "About", "around" and "just about" mean an estimated cap. Don't use them for anything else.
- An amount of a dollar or more has both its cents in a sentence, or none: "$3.90 a month", "$20 a month". Charts and their cards trim them.
- Name a control for what it does: "Add Claude Max", "Pick for me". When several read the same, a screen reader also hears which one: "Swap" or "Remove", then the plan's name.
- The opening week is an example. Never call it typical: nobody has measured that.
- Sentence case and plain words. No labels above headings, and no slogans.
