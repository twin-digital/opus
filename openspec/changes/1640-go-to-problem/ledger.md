# Ledger

Plan of #1640.

## Decisions of the planner

- Ruling: one change with 6 tasks (design-record.md, "The outline"). No part can merge alone with a use. Cost if wrong: one more final review.
- Ruling: the mark of a go-to stays until the next go-to or a change of the selection, in place of a mark for a short time (Proposed in #1640; D6). Cost if wrong: a timer in the mark and in its tests.
- Ruling: the focus stays on the row after a go-to (D4). Cost if wrong: one focus move in `Page.goTo`.
- Ruling: `Copy location` for each selected row with a file, not only a row with no thing (D5). Cost if wrong: one condition.
- Ruling: a row with a line in a code file goes to the code before its thing (D3 rule 1), so a fault of a run with a line goes to the script. Cost if wrong: the order of two rules.
- Ruling: the browser test sets fixed rows through `Workbench.problems` (D10), as criterion text of #1640 asks. Cost if wrong: a test option in place of a member.
- Ruling: no field mark in the row `Fields` of the component type panel, because #1649 changes that row (design-record.md). Cost if wrong: one more mark later.
- Ruling: the look and feel copies the current item of the entity list and the badges of the catalog; no new token. The autonomous flow decides it with no visual companion.
