# Interaction

How the pages behave in use. [`DESIGN.md`](../DESIGN.md) says what they look like and hold.

## Keyboard

What has the focus stands in a 4 px ring of its region's ink, 3 px clear of it. On something that is a region itself, such as a label, the ring is inside the edge instead, so it never lies on a region where its color is lost. A chart's point has a circle round it instead, which stays solid when the point would fade, and a model's name at the end of its line is underlined. Going to the site's other page puts the focus on its title, and going back puts it on the link the visitor left through. The first stops on each page skip to the comparison and, beside the rail, to its lists of models and plans. Those two scroll the rail alone.

No press leaves the focus on nothing or out of sight:

- A plan or a model keeps the focus when it is pressed. Taking a box out moves the focus to the same button of the next box, else of the one before it, else to the title.
- A button that goes once it is pressed hands the focus to what takes its place: "Add Claude Max" to the title, "Compare the other 7" to the first plan in the list, "Back to the flagships" to the first model, and "Draw your week's models" to the benchmark in the chart's sentence. A model from the longer list, dropped while that list is closed, hands it to the button that opens the list.
- "Clear" on an empty list, the button that is on in a pair, and a download that is running do nothing when pressed. They stay in reach and say so with `aria-disabled`, because turning `disabled` while a button is pressed would drop the focus.
- A card that closes with the focus in it gives that back to its point, and scrolls the point into view. A phone's list gives it back to the button that opened it, and Escape there closes the list alone.
- A card that only previews a point goes when the focus leaves that point. It names its sources, and links them once it is pinned.

The mouse and the focus can be on different points. The card shows the one reached last, or the comparison that is held, and docks clear of the one that has the focus. While the focus is in a card, the mouse doesn't change it.

## Motion

Only the boxes, the week in them and their names move. When the week or the comparison changes, they go to their new place in 0.35 seconds. With reduced motion they jump, and a shared link opens with them in place. On a chart, what isn't singled out fades. Nothing plays by itself.

## Screen readers

A screen reader hears a changed week and its answer once the page has held still for 0.7 seconds, and on the front page also what that means for the plan the visitor pays for. `Announced` (`src/components/week/Announced.tsx`) waits, so dragging the slider doesn't read out every step. A plan's button says its brand, its price and what a thin edge means for it. The field that finds a model says how many it found, and names those that are listed above it. In the table, the name of each plan with a box comes with how its cap is known.

## When something doesn't load

A shared link's view stays hidden until it is drawn, and so does the header's link to the other page, which would lose that view until then. If its scripts haven't come after 10 seconds, the example week shows, with a note that this isn't the link's own. Without JavaScript, a note says the page can only show the example.
