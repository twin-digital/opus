# Ledger of 1787-even-ticks

Base: plan commit 7fca8b357; main merged 2026-12-09 (1556 archived).

- Task 1: done. Commits 93d85f21b (clock, tests, docs) and 0f68027d3 (assertion [500, 500] in construct-manager product-construct.test.ts, a consequence of the timer restart). Review: 0 findings (.superpowers/T1-review.txt). Steps 1.1 to 1.5 checked.
- Task 2: UI run needed. It needs the one UI test run (R-005) and the gate runner holds it now. The sublead did not start it.
- Task 2: stopped at 2.3 (D5). Run by the sublead (it held the UI run). Motion p95 above 2.00 at 16 ms: production 2.60 px, development 2.82 px (rerun of production: 2.71 px). At 33 and 50 ms: 1.65 px on both pages. Tick cases and the 6 frame cases ran with 0 not valid and 0 lost. One-off gap copy at the page, 16 ms production: 383 gaps under 8 ms and 200 over 24 ms of 999, next to 380 and 201 of the diagnosis. The clock sends even ticks, but they arrive in bunches at the page, so the link or the page makes the bunches. No report file written; the bench, the renderer, and the limit are unchanged. The lead agent decides.
- Plan fix 2026-12-09 (ruling R1, option b): steps 2.1 and 2.2 checked; 2.3 moves to Task 5. Added D6, Task 3 (diagnosis, one UI run), Task 4 (placeholder, written after Task 3), and Task 5 (measure again). Proposal, Non-Goals, and first risk updated. Issue #1787 "Work" updated; "Done when" unchanged.
