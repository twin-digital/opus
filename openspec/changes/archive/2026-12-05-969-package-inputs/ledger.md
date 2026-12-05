# Ledger of #969

Resume point of the sublead loop. One line for each step.

- Base: branch `969-package-inputs`, head 43ad36ec of the reviewed plan, then merge of `origin/main` a2242899 (merge 5285231d). The merge had no conflict. No requirement changed by the merge. Facts after the merge: #877 is on main (`agent/src/wishes/undo-notes.ts` exists, port 4198 is used by the wish box), so the package notes of Task 4 go to `undo-notes.ts`, and Task 6 uses port 4199.
- Sublead 1: tasks 1 to 4.

| Task | Status | Head     | Notes                                                                                                                                                                                   |
| ---- | ------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | done   | 9f479cb0 | reviewed, 1 Minor deferred (T1-M1); core build, typecheck, lint, test pass                                                                                                              |
| 2    | done   | 0b829c1c | 6 findings (5 fixed, M2 escalated as spec gap); gaps of the implementer in .superpowers/T2-implementer.txt                                                                              |
| 3    | done   | 4b68dcaf | 5 Minor, 4 deferred, M1 escalated as spec gap                                                                                                                                           |
| 4    | done   | a94a78be | 3 Minor: M1 deferred, M2 fixed, M3 escalated as plan gap                                                                                                                                |
| 5    | done   | 298746fe | 3 Minor: M1, M2 fixed, M3 deferred; baselines components-packages-{light,dark}.png (one test id per group); props: no scripts or problems (the check carries scripts), new InstallBadge |
| 6    | done   | 1675955d | 1 Important fixed (T6-I1), M2 fixed, M1 and M3 deferred; panel gets optional problems prop; port 4199                                                                                   |
| 7    | done   | 5dbb5327 | 7 Minor: M1, M5 fixed, 5 deferred; blueprint has no text to update; guide passes on Node.js 26, 17 pass 1 skipped (step 14)                                                             |
