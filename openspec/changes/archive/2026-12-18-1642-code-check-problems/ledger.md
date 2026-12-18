# Ledger

Plan of #1642. The branch starts from `main`. #1636, #1637, #1638, #1640, and #1641 are merged.

## Decisions of the planner

- Outline: 4 tasks, no part that can merge alone with an effect (the rule of D10 needs the key `check`), so one change.
- Ruling: one key `check` for all files, as the comment of #1636 on #1642 says (D1). Cost if wrong: one key for each file, near the limit of 100 keys.
- Ruling: the source reads the hub (the code part, the definitions, the installed packages), not the disk (D1, R2). Cost if wrong: a watch of two folders.
- Ruling: a second checker in the start script, not the checker of the tool server (R1). Cost if wrong: a `ToolServer` method and a change of `agent`.
- Ruling: the rule of one row is on the page, in `joinProblems` (D10), and it hides only a syntax error of the loader and a transform error with a line. Cost if wrong: a rule in the workbench process that reads three keys.
- Ruling: a change of `installed.product` checks each file (R3). The issue does not name it.
- Ruling: the progress is one constant `message` row (R4).
- Ruling: the fixture is two scripts (`Color`, `Count`) and two views (`Count`, `ClearColor`) of `sample-product`, in `workbench-app/tests/fixtures/code-check/`.
- Bug #2614 touches the start tests; the change does not correct it (Task 2.3 names it on a failure).

## Apply

- Task 1: done (implementer, review, 1 Minor deferred). Review: `.superpowers/T1-review.txt`.
- Task 2: implemented and reviewed (`.superpowers/T2-review.txt`). Open: T2-I1 (Important, escalated: needs a ruling for the fixer). After the fix, a re-review. Then Tasks 3 and 4.
- Task 2 re-review (`.superpowers/T2-re-review.txt`): T2-I1, M1, M2 fixed. New T2-I2 (Important, fixed): no evidence of a failing run and 5 runs of the fix. Fixed: evidence in `.superpowers/T2-fixer-report.txt`.
- Task 3: implemented, reviewed, T3-I1 fixed (rulings r2-r6). Re-review (`.superpowers/T3-re-review.txt`): T3-I2 (evidence gap) fixed, report `.superpowers/T3-fixer-report.txt`.
- Task 4: implemented (`.superpowers/t4-implementer.txt`), reviewed (`.superpowers/T4-review.txt`); T4-I1 fixed by a text-only edit. Tasks done.
