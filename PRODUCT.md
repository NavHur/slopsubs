# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who code with AI models and pay for them, or are about to. They know roughly which models they use and how much, and they often have a few plans in mind. They want to compare those, find out which subscription holds their week for the least money, or decide whether to keep the one they have. Many arrive from a link someone shared, on a phone.

A second group checks the work: readers who want to see what a benchmark task costs on each plan, where a figure comes from, and how sure it is.

## Product Purpose

SlopSubs shows how much of a week's work an AI subscription holds. A plan's price says little on its own, because each one caps use differently and few vendors publish the cap in dollars. SlopSubs turns every cap it can source into the same unit, API-priced dollars a week, and holds each plan against the week the visitor sets.

Success means the visitor sees an answer before doing anything, picks the plans and models they want compared, changes the week to match their own, and can check what the answer rests on.

## Positioning

A subscription is a box with its price on it and no word about its size. The page draws the size. It opens on an example week with its answer already given: three plans' boxes to one scale, with the week in each. Which plans stand there, and which models run the week, is the visitor's choice. The charts behind the boxes are the proof, one step further in.

## Operating Context

Two prerendered pages: `/`, with the compared plans' boxes and the charts, and `/plans`, with a table of the plans against ten round sizes of week and the visitor's own. Both have the week and its models at the top, and the lists of plans and models open from there, from beside the boxes and from the charts. On a phone, two buttons that stay in sight open them. The choices and the open chart are in the URL, with any point pinned on it, so a link opens what its sender saw. Where the page did the picking, a link follows the data of the day, except that an older link which sets the charts and names no plans keeps the three it drew then. A scheduled agent refreshes the data twice a day and can't edit code, so prices, scores and models' names change without anyone touching the design. Adding or dropping a plan or a model takes a change to the code.

## Capabilities and Constraints

- The visitor picks which plans to compare, out of all of them. Until they do, the page compares the cheapest plan that holds the week, or the one that comes closest, with up to two others: from other vendors, those that hold most for about its price, or the nearest prices left, the answer's own vendor included, when fewer than two other vendors run the week. With a budget, the answer can be over it when no plan within it holds the week. When only a few plans run the models within the budget, one press compares them all.
- The visitor picks which models run the week. Either any one of them will do, and each plan is weighed on the one it holds most of, or they use them all, and each has a share of the week. The page opens on the flagships, where any one will do.
- The week is an amount of API dollars, or of benchmark tasks at a chosen effort. A monthly budget is optional.
- The title says which compared plan holds the week for the least money, that paying per token costs less, or that none holds it. When a plan that isn't compared does better, the title's note names it and can add it.
- The boxes, the table and every chart follow the same picks. Only an older link can draw other models on its charts, and the page then says so.
- A visitor who says which plan they pay for reads whether to keep it or switch, or why the page can't tell.
- The page doesn't measure the visitor's week. It points to ccusage, which reads the logs that coding agents leave on their computer.
- Four charts: cost against score, cost with time and score in 3D, tasks per week, and cost per task. Each downloads as a PNG, unless it has nothing to draw.
- A plan with no known cap can be compared, and the page says that nobody knows its size. It gets no box and no line on a chart.
- A cap is measured from SlopSubs' own usage samples, published by the vendor, or estimated by someone named beside the figure. `src/data/samples.json` holds the samples, and it is empty today.
- There are no accounts, and nothing about the visitor is stored except a theme choice.

## Brand Commitments

- Keep the name, SlopSubs.
- An estimate never looks measured. Its box has a dashed edge, its marker is half filled, and its sentence says "about" or "around".
- Name the source of every cap, price and promotion, and link to it.
- Use no company's logo or colors as decoration.

## Evidence on Hand

- The data in `src/data`, with a source URL on every plan, cap and promotion.
- The import scripts and their checks in `scripts/`, and the terms in `GLOSSARY.md`.
- A case study at https://pnav.dev/projects/slopsubs/.
- No usability study, testimonials or traffic figures exist, and future work must not invent them.

## Product Principles

- Open with an answer, not a form.
- Keep every choice in sight, and make it look like one.
- Show the size that the price leaves out.
- Keep the proof one step away, never in the way.
- Say how sure a figure is wherever the figure appears.
- Survive the next data refresh: a longer name, a new plan or a missing one must not break the page.

## Accessibility & Inclusion

Target WCAG 2.2 AA in both themes, from 320 px to ultrawide. Everything must work by keyboard, by touch and with a screen reader. Nothing is said by color or shape alone: a sentence beside each picture says the same. Reduced motion and high contrast are honored.
