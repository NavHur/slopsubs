# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who code with AI models and pay for them, or are about to. They know roughly which models they use and how much, and they want to know which subscription holds that for the least money, or whether to keep the one they have. Many arrive from a link someone shared, on a phone.

A second group checks the work: readers who want to see what a benchmark task costs on each plan, where a figure comes from, and how sure it is.

## Product Purpose

SlopSubs shows how much of a week's work an AI subscription holds. A plan's price says little on its own, because each one caps use differently and few vendors publish the cap in dollars. SlopSubs turns every cap it can source into the same unit, API-priced dollars a week, and holds each plan against the week the visitor sets.

Success means the visitor sees an answer before doing anything, changes the week to match their own, and can check what the answer rests on.

## Positioning

A subscription is a box with its price on it and no word about its size. The page draws the size. It opens on an example week with its answer already given, and shows every other plan's box at the same scale. The charts behind it are the proof, one step further in.

## Operating Context

Two prerendered pages: `/`, with the week, the plans' boxes and the charts, and `/plans`, with every plan against every size of week. Every view is in the URL, so a link opens what its sender saw. A scheduled agent refreshes the data twice a day and can't edit code, so plans and models appear, disappear and change names without anyone touching the design.

## Capabilities and Constraints

- The week is any flagship model or chosen ones, in API dollars or benchmark tasks, at a chosen effort, on a chosen budget.
- The answer is the cheapest plan that holds the week, or paying per token when that costs less, or the plan that comes closest when none holds it.
- A visitor who names the plan they pay for sees its box marked and reads whether to keep it or switch.
- The page doesn't measure the visitor's week. It points to ccusage, which reads the logs that coding agents leave on their computer.
- Four charts: cost against score, cost with time and score in 3D, tasks per week, and cost per task. Each downloads as a PNG.
- A plan with no known cap is listed and never drawn.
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
- Show the size that the price leaves out.
- Keep the proof one step away, never in the way.
- Say how sure a figure is wherever the figure appears.
- Survive the next data refresh: a longer name, a new plan or a missing one must not break the page.

## Accessibility & Inclusion

Target WCAG 2.2 AA in both themes, from 320 px to ultrawide. Everything works by keyboard, by touch and with a screen reader. Nothing is said by color or shape alone: a sentence beside each picture says the same. Reduced motion and high contrast are honored.
