# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who code with AI models and pay for them, or are about to. They know roughly which models they use and how much, and they want to know which subscription covers that for the least money. Many arrive from a link someone shared, on a phone.

A second group checks the work: readers who want to see what a benchmark task costs on each plan, where a figure comes from, and how sure it is.

## Product Purpose

SlopSubs shows how much of a week's work an AI subscription covers. A plan's price says little on its own, because each one caps use differently and few vendors publish the cap in dollars. SlopSubs turns every cap it can source into the same unit, API-priced dollars a week, and holds each plan against the week the visitor sets.

Success means the visitor sees an answer before doing anything, changes the week to match their own, and can check what the answer rests on.

## Positioning

A plan is something that runs out. The page opens on an example week with its answer already given, and shows for every other plan the day it would stop. The charts behind it are the proof, one step further in.

## Operating Context

One prerendered page, `/`. Every view is in the URL, so a link opens what its sender saw. A scheduled agent refreshes the data twice a day and can't edit code, so plans and models appear, disappear and change names without anyone touching the design.

## Capabilities and Constraints

- The week is any flagship model or chosen ones, in API dollars or benchmark tasks, at a chosen effort, on a chosen budget.
- The answer is the cheapest plan that covers the week, or paying per token when that costs less, or the plan that gets furthest when none covers it.
- Four charts: cost against score, cost with time and score in 3D, tasks per week, and cost per task. Each downloads as a PNG.
- A plan with no known cap is listed and never drawn.
- A cap is measured from SlopSubs' own usage samples, published by the vendor, or estimated by someone named beside the figure. `src/data/samples.json` holds the samples, and it is empty today.
- There are no accounts, and nothing about the visitor is stored except a theme choice.

## Brand Commitments

- Keep the `slopsubs` name, in lowercase as its wordmark sets it.
- An estimate never looks measured. It ends in a slant, its marker is half filled, and its sentence says "about" or "around".
- Name the source of every cap, price and promotion, and link to it.
- Use no company's logo or colors as decoration.
- The page's iris is SlopSubs' region on [pnav.dev](https://pnav.dev).

## Evidence on Hand

- The data in `src/data`, with a source URL on every plan, cap and promotion.
- The import scripts and their checks in `scripts/`, and the terms in `GLOSSARY.md`.
- A case study at https://pnav.dev/projects/slopsubs/.
- No usability study, testimonials or traffic figures exist, and future work must not invent them.

## Product Principles

- Open with an answer, not a form.
- Say what runs out, and when.
- Keep the proof one step away, never in the way.
- Say how sure a figure is wherever the figure appears.
- Survive the next data refresh: a longer name, a new plan or a missing one must not break the page.

## Accessibility & Inclusion

Target WCAG 2.2 AA in both themes, from 320 px to ultrawide. Everything works by keyboard, by touch and with a screen reader. Nothing is said by color or shape alone: a sentence beside each picture says the same. Reduced motion and high contrast are honored.
