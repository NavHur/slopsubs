# Browser Checks

Each script serves `dist/client` and drives Chromium through `playwright-core`
(`bunx playwright-core install chromium`). Hosted CI runs none of them.
`scripts/ci-heavy.sh` runs the three that pass or fail: shared links,
comparison fit, and complexity smoke without `--compare`.

## Profiling The Home Page

```bash
bun run profile-page --out profile.json
```

It builds the site unminified, so component and function names survive (React
stays in production mode). At a desktop and a phone size it drags the week's
slider from one end to the other, the one gesture that redraws the page as fast
as a finger moves. At the desktop size it then hovers up to a dozen points on each
chart. It reports:

- which components rendered, counted through the React DevTools hook, and how
  often the page read layout (`getBoundingClientRect`, `getComputedStyle`). This
  drag compares two fixed plans, so a chart among the components it renders is a
  regression;
- script time over a drag of the page as it opens, under 4x CPU throttling, and
  how much of it is React's render and commit work and how much the page's
  layout reads, the median of three runs. The two overlap where React's work
  reads the layout. There the page picks the plans, so the charts redraw where a
  larger week changes its picks.

The unminified build replaces `dist/`; build again before deploying.

## Shared Links

Every view lives in the URL, but each of the site's two pages is prerendered
once, with the default view. A link that sets view params hydrates with that default and
draws its own view straight after, hidden until it has, so it neither fails
hydration nor shifts. To check a set of shared links against the build:

```bash
bun run check-shared-links
```

It builds first and opens each link at five widths, from 1440px down to 360px.
It fails on:

- any console error, React's hydration error #418 among them;
- a view left hidden, the wrong benchmark, or a page that scrolls sideways;
- a link to a chart that does not open that chart with the charts at the top of
  the window, or any other link that does not open at the top of the page;
- a view unlike the one that `scripts/shared-links.ts` expects of the link;
- a `chart`, `pin`, `vs` or `camera` the URL loses;
- a view that shows before slow scripts have run. This case holds the scripts
  back for 3 s: a bundle that is slow or never loads keeps the view hidden for
  10 s, and then the default view shows with a note that it isn't the link's
  (`src/styles.css`). A shorter wait would flash the default view and shift the
  layout.

At phone widths it also focuses each cost dot in views with wrapped rows, and
fails if reading one changes its row's height or if no row in a view wraps. It
prints each link's layout shift too.

## Comparison Fit

Pin a point and hover another, and the tooltip compares them in a table whose
columns take their content's width. To check it fits:

```bash
bun run check-comparison-fit
```

It builds first, then compares the cheapest point with the priciest (the
widest change chip) and a spread of other pairs at 320px, 360px, 390px and
desktop widths, and fails if a figure or chip breaks over two lines or the table
spills out of its card. At desktop width it also pins a point whose card covers
another point, and fails unless hovering the covered point still previews it
while the card's link and close button stay clickable. Then, still at that width,
it opens the list of models with its longer part, and what the boxes' sizes rest on, and fails
if a button, link or select in the strip, in that list, or on and under the boxes, is under 24px
tall. Phones narrower than 320px are out of scope.

## Complexity Smoke

Before a refactor, record screenshots of the built page, then compare the
refactored build against them:

```bash
bun run complexity-smoke -- --out /tmp/before
bun run complexity-smoke -- --out /tmp/after --compare /tmp/before
```

It builds first, serves `dist/client` (or opens `--origin URL`), and uses the
page at a desktop and a phone size, in the dark theme:

- the slider and the amount both change the answer, and the week reaches the URL;
- at eleven sizes of week, the title and every plan's name and price fit their
  place, and no box or week rises over the answer;
- a press on a plan compares it, a second takes it out, and the plan keeps the
  focus;
- taking the first box out, and then the last, moves the focus to the same button
  of the box beside it, fully in sight;
- "Every plan" opens that page with the focus on its title, and a size of week
  there leads back to its answer;
- Tab onto a chart point that barely shows at the window's bottom scrolls all of
  it into sight;
- a point pins from the keyboard, and closing its card gives it the focus back;
- at the desktop size, a plan pressed after "Swap" takes the other's place, and
  the focus goes to the title once the list closes;
- at that size too, a plan's name in the list shows on the pointer, the focus and
  once picked without moving its button, and tabbing back up a short window's list
  keeps the focus fully in sight at every step;
- Escape in the list of plans closes only the list, keeps the pinned
  point, and gives the focus back to the button that opened it;
- each chart's tab opens it and names it in the URL, and a press at the center of
  any of its points reaches that point;
- with every plan and model on the cost chart, the last model's name can be
  pressed;
- the 3D chart's axis labels carry the halo that keeps them legible;
- each chart downloads its image from the keyboard, the same one at both sizes,
  with none of the chart's links in it, and the button keeps the focus.

"Fully in sight" means inside the window, not cut off by an ancestor, and not
covered by anything sticky or fixed, within 1px (`checkFocusInSight`). Cover is
found by hit tests at nine points of the element. The focus ring round it doesn't
count.

With `--compare` it also fails on screenshots or images that differ. `--compare`
must not be the `--out` directory.

## Paint Metrics

```bash
vp build && bun run measure-paint
```

loads `/` cold five times (`--runs N`, a positive whole number, for more) on a
phone viewport, throttled like Lighthouse's mobile preset (`--throttle
desktop` for the desktop one). Files arrive compressed, as the host sends them,
so the first paint can beat the web font and any shift from its swap counts. The
first request to any other origin waits three round trips for DNS, TCP, and TLS,
which Chromium's throttle leaves out. It prints the median first paint, first
contentful paint, largest contentful paint, cumulative layout shift, and when
the last web font arrived.
