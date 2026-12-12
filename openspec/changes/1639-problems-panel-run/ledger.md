# Ledger

Plan of #1639. Base: `main` `bf7c221ef`, with #1636 and #1638 merged.

## Decisions of the planner

- Ruling: the rows of a failed task come from the part `tasks`, not from `taskResult` (D4). Cost if wrong: one function of `run-problems.ts`.
- Ruling: the fault gets `line` in `update`; `scripts` does not change (D1). Cost if wrong: a move of one internal function.
- Ruling: no row for `reloadError` (D7), by D6 of #1637. The issue text "With no #1637, this issue makes the row" does not apply, because #1637 is planned. Cost if wrong: one more row in `runProblemRows`.
- Ruling: the page opens one stage link in `Page` (D5). Cost if wrong: a move of one hook call back to `Content`.
- Ruling: the run problems are a new capability `wishem/workbench/run-problems`, not a delta of `wishem/workbench/problems-panel`, in the form of `wishem/workbench/view-problems` of #1638. Cost if wrong: a move of the requirements at the archive.
- Ruling: `BottomDock` makes the rows of the run, because it calls `useProblems` on `main` (D5). Cost if wrong: a move of three hook calls to `Page` (#1640 does that move).
- Ruling: the rows of a failed task of the product are apart from `workbenchTaskRows`: they have a thing and a file. Cost if wrong: one shared filter function.
- Ruling: 4 tasks, one change (design-record.md, "The outline").

## Rulings of the plan review

- Ruling: R1 (I1): A task that its own view stops gives no row.
- Ruling: R2 (I2): Accept the correction. useRunProblems takes PortReader | undefined, and one component applies withRunFailure before the panel and the tab count.
- Ruling: R3 (M1): Accept the first correction: waitText gets the label as the callout gets it.
- Ruling: R4 (M2): Accept. The spec gives the file and the thing only to a fault with an entity.
- Ruling: R5 (M3): Accept the correction.
- Ruling: R6 (M4): Accept for D1, "Interfaces", and the README. The spec of update stays.
- Ruling: R7 (M5): Accept. withRunFailure compares the texts after each path becomes its last name.

## Task log

- T1 done: commit f4f094b5a, review 0 C, 0 I, 2 M (deferred).
- T2 done: commits 01487fd91, 46c181cbd; review 0 C, 1 I (fixed), 1 M (deferred). Full workbench-app test needs wishem-agent dist built (environment).
- T3 done: commits b9d28cc63, f31751bde; review 0 C, 1 I (fixed). Baselines components-problems-*.png written locally with CI=1; CI must confirm.
- T4 done: commit 171d1819c; review 0 C, 0 I, 2 M (deferred). All 4 tasks done; no gate runner, no final review, no merge (brief).
