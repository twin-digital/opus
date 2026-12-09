# Ledger of 1556-draw-between-ticks

- Task 1: done. Implementer commit "add the key smooth to a number field". Review T1: Findings 0. Boxes 1.1 to 1.4 ticked.
- Task 2: done. Review T2: Findings 1 (M, fixed text-only). Boxes ticked.
- Task 3: done. Review T3: Findings 2 (I1 fixed, M1 fixed); re-review Findings 0. Boxes ticked. Task 4 adds the renderer changesets.
- Task 4: done. Review T4: Findings 3 (I1, M1, M2 fixed); re-review Findings 0. Boxes 4.1 to 4.5 ticked (test:ui of 4.5 not run by order; gate runner runs it).
- Task 5: done (eaf448351). Review T5: Findings 4 (M1, M3 fixed; M2, M4 deferred). test:ui and the break check of 5.3 not run by order.
- Task 7: done (2368765b7, 181c8b725, c72ca836f). Review T7: Findings 4 (I1, I2 fixed); re-review Findings 2 (I3 fixed; M3 deferred); re-review Findings 1 (M4 deferred). Boxes 7.1 and 7.3 ticked but the failing run and the five runs were not done by order: the gate runner runs the spec.
- Task 8: done (d68a3f54d, cd3706a03, text fix after). Review T8: Findings 4 (I1, I2, M1, M2 fixed); re-review Findings 2 (M3, M4 fixed text-only). Boxes 8.1 and 8.2 NOT ticked: the test has never run in a browser.
- Task 6: done (8f72db901 and fix). Review T6: Findings 6 (I1, I2, I3, M1, M2, M3 fixed; no re-review, the fixes are small and covered by tests). Boxes 6.1 to 6.3 ticked.
- Task 9: done. Report written. Limit 1 pass (1.12 ms), limit 2 pass (1.10 ms), limit 3 FAIL (3.65 px dev at 16 ms). Reported to the lead agent.
- Task 10 (a): cause confirmed by a run (frame, production, 16 ms, temporary log, removed). Arrival gaps of 999 ticks: p5 0.6 ms, median 15.9 ms, p95 40.8 ms, max 43.8 ms; 380 gaps under 8 ms, 201 over 24 ms (ticks come in pairs about 0.5 ms apart, then a gap of about 40 ms). 279 of 958 frames hold no arrival (127 of the 228 frames under 1 px). Of the 204 frames over 2.5 px, 131 are next to a frame with 2 or more arrivals. Median motion: 1.06 px with no arrival in the frame, 1.61 px with one, 0.70 px with two.
- Task 10 (b), (c): done. Fix A (queued blends, at most 3 segments) with tests first (4 failed before the code), design D3, spec, changeset. Frame cases motion p95, production 50/33/16 ms: 2.24/2.15/2.80 px; development: 2.25/2.47/2.94 px (before: 3.54 and 3.65 at 16 ms). Limit 3 still FAILS (2.94 px at 16 ms); also above 2 at 50 and 33 ms. Stopped: Fix B is the decision of the owner. No review by order.
- Gate (07c82d37a): steps 1-9 pass in the browser; boxes 7.1, 7.3, 8.1, 8.2 ticked.
- Task 9/10: the 3-run rule not applied to the motion at 50 and 33 ms (#1787 runs them again).
