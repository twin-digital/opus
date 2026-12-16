# Ledger

Plan of #1641.

## Decisions of the planner

- Ruling: one change with 4 tasks (design-record.md, "The outline"). The `ui` part alone gives a person nothing. Cost if wrong: one more final review.
- Ruling: apply after #1640 (design-record.md, "The apply order"). The entity filter uses `problemPlace` of #1640 for a row with no thing, and the panel and the table of #1640 are the base of the filter bar and the sort header. The issue gets the relation "blocked by #1640". Cost if wrong: a copy of the code place rule in this change.
- Ruling: the start order is the sort `Severity`, ascending, with ties in the fixed order of #1636 (D5), in place of a state with no sorted column. Cost if wrong: a third state of a header.
- Ruling: the counts of the severity buttons count the full list (D8), as the tab does. Cost if wrong: one more call of `countProblems`.
- Ruling: one shown line `<shown> of <count> shown.` for the filters and the limit. It replaces the limit line `100 of <count> problems shown.` of #1636, so the requirement "The panel has a limit of rows" is MODIFIED. Criterion 2 of #1641 gives the text `2 of 6 shown`. Cost if wrong: two texts.
- Ruling: `Clear filters` keeps the sort; the sort is not a filter. Cost if wrong: one more value in `clearFilters`.
- Ruling: a selection of an entity of the workbench model gives no scope, and `Selected entity only` then shows `No entity of the product is selected.` The problems are of the product. Cost if wrong: one more text.
- Ruling: a filter that hides the selected row of #1640 removes the selection. Cost if wrong: one condition.
- Ruling: the browser test has its own fixture and mode `--problem-filters`, on the setup of `--problem-selection` of #1640. Cost if wrong: a second set of rows in one fixture.
- Ruling: the look and feel uses the tokens and the components of the catalog, with no visual companion. The autonomous flow decides it (design-record.md).
- Note: the MODIFIED requirements copy the text of the branch `1636-problems-panel`, because #1636 is not on `main`. The finisher reads the main spec again before the archive (tasks.md, "Workflow follow-up").

## Rulings of the plan review

- Ruling: R1 (with Minor 5), accept finding 1. One rule for the selection in `problem-navigation` (MODIFIED "A row goes to its thing"). The requirement "A hidden row leaves the selection" is removed. The selection follows the shown rows (a filter or the limit).
- Ruling: R2, accept finding 2. MODIFIED "The rows with a keyboard": the sort buttons come before the rows. Task 4 changes step 9 of `problem-selection` and of the guide of the milestone.
- Ruling: R3, accept finding 3. A `script` or `view` thing with no `componentType` gets its type from the sidecar (D4 rule 3).
- Ruling: R4, accept Minor 4. The signature is `entityScope(selection: readonly string[], parts: PlaceParts)`.
- Ruling: R5, joined with R1.
- Ruling: R6, accept Minor 6. The match uses the trimmed text.
- Ruling: R7, accept Minor 7. A real space is between the label and the count span.
- Ruling: R8, accept Minor 8. The accessible name and the placeholder are `Filter problems`, with no visible label.
- Ruling: R9, accept Minor 9. The pressed state has a check mark before the label.
- Ruling: R10, reject Minor 10. The unit test of Task 2.1 covers a match on the label of the thing only.
- Ruling: R11, accept Minor 11. The specimen "Table, sortable" shows an ascending and a descending column.
- Note: the MODIFIED requirements of `problem-navigation` copy the text of the branch `1640-go-to-problem` (18cd6996e), because #1640 is not on `main`. The finisher reads the main spec again before the archive.

## Apply progress

- Task 1: done. T1-I1 fixed (5 UI runs, all 16 passed). Baselines of the groups forms and tables wait for the CI run of PR 2527 (ci-baselines.mjs; the lead takes them later).
- Task 2: done (f91d4f2d5), review T2-review.txt, 2 Minor deferred.
- Task 3: done (7b18b81d6), review T3-review.txt, 2 Minor deferred. Baselines of the group problems wait for the CI run of PR 2527. start.test.ts fails in the worktree (no dist of wishem-agent).
- Task 4: done (72e610939). T4-I1 rejected as Minor class (ruling R1), T4-I2 fixed and re-reviewed (T4-re-review.txt), T4-M2 deferred. origin/main merged (c6f146549). Baselines of forms, tables, problems wait for the CI run of PR 2527 (the lead takes them later). The ship of 72e610939 used --wip: lint of @thrashplay/wishem and designer-driver fails with no change of those packages (no-unsafe on dist import). All 4 tasks done.
