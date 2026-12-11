# Ledger

Ruling: `1656-plan-rulings.txt` I-4 and I-5: 5 runs for each test with real files (3 plain, 2 with `under-load.mjs`); the timing test has a CI limit of 2.0 and the limit 1.2 only with `WISHEM_TIMING=1`.

Not run: UI run (a later gate runner runs each UI test).

## Tasks

- [x] Task 1 (review: 0 findings)
- [x] Task 2 (review: I1 fixed by five runs, M1 deferred; UI: not run: UI run)
- [x] Task 3 (review: I1 fixed, re-review M1 deferred; UI: not run: UI run)
- [ ] Task 4 (stop: implemented, not reviewed, AC 5 ratio 1.36-1.48 over 1.2; see T4-impl.txt; istanbul ignore on containerEnd to check; escalated)
- [ ] Task 5
