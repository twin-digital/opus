# Ledger

Ruling: R1 apply I1 (stickSteps form), M1-M6 (M2 check-change.mjs form) in the change

Ruling: R3 of `1572-t1b-rulings.txt`: `design.md` "Context" says that the builder starts with `collectInputMaps`

Ruling: R1 of `1573-plan-rulings2.txt`: a key event uses the snapshot and the stick steps of the last frame, and does not change the memory (D6, `actionValues`, tests)

Note of the plan review (not a finding, no issue unless the owner asks): the cover of a build needs a key or a click on `Start`. A player with only a gamepad cannot press `Start`.

Task 1: done (5690df6fd), review T1-M1 deferred.
Task 2: done (616ca2efb), review T2-M1..M3 deferred.
Task 3: done (c97174d33), T3-I1 escalated to the gate runner (UI run of input-map.page.ui.test.ts), T3-M1 deferred.
Task 4: done (55481022c), T4-M1 deferred. Next: Task 5 (needs the UI run of the gate), Task 6.
Task 5: done (dac7f071c), T5-I1 fixed, T5-M1 fixed, T5-M2 deferred (UI run of the lead: failing run, 5 runs, steps 1-12 of the test guide, test:ui of workbench-app). Next: Task 6.
Task 6: done (d5d8a702a), T6-I1 and T6-I2 fixed, T6-M1 deferred (UI run of the lead: failing run, 5 runs, steps 13-16, test:ui of product-build). Tasks done; gate next.
Final review: 0 Critical, 1 Important (F-I1 fixed), 4 Minor (fixed); report /workspace/.agent/wishem/reports/1573/final.txt. Gate pass; archived as 2026-12-12-1573-gamepad-input-map.
