# Browser Checks

## Profiling The Home Page

```bash
bun run profile-page --out profile.json
```

It builds the site unminified, so component and function names survive
(React stays in production mode), and serves `dist/client`. In Chromium it
wheels the page to its end and back at desktop, phone and tall desktop sizes,
follows each nav link and a deep link, and hovers each chart's points. It
reports:

- which components rendered, counted through the React DevTools hook, and how
  often the page read layout (`getBoundingClientRect`, `getComputedStyle`);
- script time over the scroll pass under 4x CPU throttling, split into React's
  render and commit work and the page's layout reads (`getBoundingClientRect`,
  `getComputedStyle`), the median of five runs;
- the section the nav marks and the URL's `chart` after every step, so two
  builds' JSON reports show whether the nav behaves the same.

The unminified build replaces `dist/`; build again before deploying.

## Shared Links

Every view lives in the URL, but the site is prerendered once, with the
default view. A link that sets view params hydrates with that default and
draws its own view straight after, hidden until it has, so it neither fails
hydration nor shifts. To check a set of shared links against the build:

```bash
bun run check-shared-links
```

It builds first, opens each link at two desktop widths, a tablet width and two phone widths, and fails on
any console error (React's hydration error #418 among them), a view left
hidden, the wrong benchmark, a page that scrolls sideways, or a view that shows before slow scripts have
run. That last case holds the scripts back for 3 s: a bundle that is slow or
never loads keeps the view hidden for 10 s (`src/styles.css`), so a shorter net
would flash the default view and shift the layout. For every link that names a section to
land on, the check fails if the section lands more than 1 px under or below the
sticky nav, or if the URL drops `chart`. The combined link must also show a completed
quiz result. At phone widths it also focuses each cost dot in views with wrapped
rows, and fails if reading one changes its row's height or if no row in a view wraps.
The check prints each link's layout shift too. Like the brand images, it needs
Chromium for `playwright-core`.

## Comparison Fit

Pin a point and hover another, and the tooltip compares them in a table whose
columns take their content's width. To check it fits:

```bash
bun run check-comparison-fit
```

It builds first, then compares the cheapest point with the priciest (the
widest change chip) and a spread of other pairs at 360px, 390px and desktop
widths, and fails if a figure or chip breaks over two lines or the table spills
out of its card. At desktop width it also pins a point whose card covers
another point, and fails unless hovering the covered point still previews it
while the card's link and close button stay clickable. Also at desktop width
it opens "Not yet measured" in the Plans panel and fails if any plan link or
summary there is under 24px tall. Phones narrower than
360px are out of scope.

## Complexity Smoke

Before a refactor, record screenshots of the built page, then compare the
refactored build against them:

```bash
bun run complexity-smoke -- --out /tmp/before
bun run complexity-smoke -- --out /tmp/after --compare /tmp/before
```

It builds first, serves `dist/client` (or opens `--origin URL`), and at a
desktop and a phone width checks that each chart section's link shares its
title's row, that the 3D chart's axis labels carry the page-coloured halo, point pinning, section jumps, and that the quiz
result's summary row items share a centre line. At the desktop width only, it
also checks the chart settings menu, including that an Escape that closes the
menu keeps a pinned point open; at the phone width only, the section links'
overflow arrows. The desktop run also runs `scripts/picker-regressions.ts`: the
selected-plan chips' overflow arrow, focus ring and scrolling into view on Tab
and after a keyboard removal, Shift+Tab focus staying below the picker tabs, and
the current section link staying in view after a resize from 620px to 390px.
With `--compare` it also fails on screenshots that differ. `--compare` must not
be the `--out` directory.

## Paint Metrics

```bash
vp build && bun run measure-paint
```

serves `dist/client` and loads `/` cold five times (`--runs N`, a positive whole number, for more) on a
phone viewport, throttled like Lighthouse's mobile preset (`--throttle
desktop` for the desktop one). The first request to any other origin waits
three round trips for DNS, TCP, and TLS, which Chromium's throttle leaves out.
It prints the median first paint, first contentful paint, largest contentful
paint, cumulative layout shift, and when the last web font arrived. It then
opens a link to each chart and fails if the current section's link ends up
under the section nav's edge fade once the fonts have loaded. Each
view holds its font request until that link is revealed in the fallback
face, so a swap that pushes it under the fade fails the run.
