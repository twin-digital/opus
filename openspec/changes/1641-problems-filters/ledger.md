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
