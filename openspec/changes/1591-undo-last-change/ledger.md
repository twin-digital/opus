# Ledger

Plan of #1591.

## Decisions of the planner

- Ruling: one change with 5 tasks. The undo bar (Task 4) has no use without the runner, so no part merges alone. Cost if wrong: one more final review.
- Ruling: the new subsystem `changes` and its runner are in `@thrashplay/wishem-agent`, next to the record walk of the wish undo, with a part of their own (D1). Cost if wrong: a move of one folder.
- Ruling: the page sends `changes/undo` with the `seq` of the step, and the runner sends `hub/rewind`, so a stale undo is refused (D3, D4). Cost if wrong: one input type.
- Ruling: a step of a page is one input; a step of another source is its run of inputs back to an input of another source (D2). #1655 decides a mark in the record. Cost if wrong: the walk of `lastStep`.
- Ruling: a start of a product construct or a change of the packages after a hand change gives no step (D2). Cost if wrong: one rule of the walk.
- Ruling: the button is in a bar of its own, `Changes`, below the views, from `Button` and the line tokens; no new token. The autonomous flow decides the look with no visual companion. Cost if wrong: the place of one component.
