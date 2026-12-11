# Ledger

Ruling: `1656-plan-rulings.txt` I-4 and I-5: 5 runs for each test with real files (3 plain, 2 with `under-load.mjs`); the timing test has a CI limit of 2.0 and the limit 1.2 only with `WISHEM_TIMING=1`.
Ruling: `ruling-t4.txt` R1 (`1656-t4-rulings.txt`): AC 5 limit 1.6 with `WISHEM_TIMING=1` (CI 2.0); exact D6 pass and the istanbul ignore on `containerEnd` stay; no owner question (issue by the agent; When to ask the owner).

Not run: UI run (a later gate runner runs each UI test).

## Tasks

- [x] Task 1 (review: 0 findings)
- [x] Task 2 (review: I1 fixed by five runs, M1 deferred; UI: not run: UI run)
- [x] Task 3 (review: I1 fixed, re-review M1 deferred; UI: not run: UI run)
- [x] Task 4 (review: I1 fixed by ruling R1 limit 1.6, review 2: M1-M3 deferred; UI: not run: UI run)
- [x] Task 5 (review: 0 findings; UI: not run: UI run)

## Task 4 timing runs (limit 1.6)

- Plain, `WISHEM_TIMING=1`: 3 runs passed; ratios 1.36, 1.49, 1.49 (read 12.8 to 14.0 ms, with location 19.0 to 19.3 ms).
- With `under-load.mjs`: 2 runs passed (limit 1.6; no ratio printed).
- Not run: UI run.
