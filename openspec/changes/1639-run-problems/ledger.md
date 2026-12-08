# Ledger

Plan of #1639. Base: the plan of #1636 (branch `1636-problems-panel`, head `05f1a0135`), not yet built. Apply this change after #1636 merges.

## Decisions of the planner

- Ruling: the rows of a failed task come from the part `tasks`, not from `taskResult` (D4). Cost if wrong: one function of `run-problems.ts`.
- Ruling: the fault gets `line` in `update`; `scripts` does not change (D1). Cost if wrong: a move of one internal function.
- Ruling: no row for `reloadError` (D7), by D6 of #1637. The issue text "With no #1637, this issue makes the row" does not apply, because #1637 is planned. Cost if wrong: one more row in `runProblemRows`.
- Ruling: the page opens one stage link in `Page` (D5). Cost if wrong: a move of one hook call back to `Content`.
- Ruling: the run problems are a new capability `wishem/workbench/run-problems`, not a delta of `wishem/workbench/problems-panel`, because that capability is not on `main` before #1636 is archived.
- Ruling: 4 tasks, one change (design-record.md, "The outline").

## Rulings of the plan review

- Ruling: R1 (I1): A task that its own view stops gives no row.
- Ruling: R2 (I2): Accept the correction. useRunProblems takes PortReader | undefined, and one component applies withRunFailure before the panel and the tab count.
- Ruling: R3 (M1): Accept the first correction: waitText gets the label as the callout gets it.
- Ruling: R4 (M2): Accept. The spec gives the file and the thing only to a fault with an entity.
- Ruling: R5 (M3): Accept the correction.
- Ruling: R6 (M4): Accept for D1, "Interfaces", and the README. The spec of update stays.
- Ruling: R7 (M5): Accept. withRunFailure compares the texts after each path becomes its last name.
