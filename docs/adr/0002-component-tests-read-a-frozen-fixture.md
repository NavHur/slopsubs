# Component and page tests read a frozen fixture, not the shipped data

Component and page tests (`src/**/*.test.tsx`) used to read the data that ships. When a refresh retired a model or dropped its cost, the tests that named it were given `skipIf` guards (2401c1d8, 36dfe197, dff38e39), so a routine refresh could silently stop testing unrelated interactions.

We decided:

- These tests read a frozen, trimmed copy of the data. A data refresh never changes it. Someone edits it only when a test needs a model, plan or cost that it lacks, or when the schema changes.
- `samples.json` is not frozen, because a data refresh never writes it.
- `InteractivePlot.test.tsx` is the one exception and stays on the shipped data. It checks that new data still lays out well on a chart, which is how the crowded press areas in #347 were found.
- Lint rejects every `skipIf` and `runIf` in these tests and in the non-test files under `src/`, whatever the condition.

Unit tests (`*.test.ts`) still read the shipped data.

## Considered options

- **Move every component test to the fixture.** Rejected: layout bugs caused by new data would surface only in the browser checks, after merge.
- **Move only the files that had skips.** Rejected: each new test that names a model would have to be added to a list by hand.
- **Reject only skips traced to the data.** Rejected: a condition that comes through a helper file would get past the rule, and no component test skips for any other reason.
- **Write a small fixture by hand.** Rejected: many tests need crowded charts and long model lists, and would have to be rewritten.

## Consequences

Apart from `InteractivePlot.test.tsx`, a passing component test says nothing about the data that ships. `data.test.ts`, the unit tests and the browser checks cover that.
