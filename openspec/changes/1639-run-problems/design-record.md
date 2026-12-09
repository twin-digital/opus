# Design record

This file holds the text that no implementer needs: the outline, the decisions that were not taken, and the open work in the same files.

## The outline

- Parts: the line of a fault in `update`; the rows of the run on the page in `workbench-app` (pure functions, one hook, one stage link for the page); the specimen of the style guide and the documents; the browser test guide with a new fixture product, and the section of the milestone guide.
- Seams: `ScriptFault.line` (update to page, through the part `update` of the stage link); `runProblemRows` and `useRunProblems` (stage link and workbench parts to rows); `useProblems(port, pageLists)` of #1636 and #1638 (rows to the panel); `withRunFailure` (the row of the run state `Failed` after the join).
- Tasks: 1 the line of a fault (update); 2 the rows of the run on the page (workbench-app, needs 1 for the type only); 3 the style guide and the documents (needs 2); 4 the browser test guide and the milestone guide (needs 1, 2).
- Dependencies: the plan of #1636 (branch `1636-problems-panel`, head `05f1a0135`). Apply this change after #1636 merges.
- Size: 4 tasks, one change. Task 1 can merge alone, but it shows nothing to a person.

## The decisions that were not taken

- Rows from `taskResult` of the part `update`. Rejected in D4: `taskResult` holds the outcome of the last input only, so the row leaves at the next tick.
- A row for `reloadError` of the part `update`. Rejected in D7: D6 of #1637.
- The line in the workbench process, from a second read of the stack text. Rejected: the stack exists only in the process that ran the handler, and the stack text must not go to the page.
- The line in `scripts` (a new export `errorLine`). Rejected: only the update subsystem needs it, and the update subsystem knows the name of the script. One package fewer.
- The column of the throw. Rejected in D1: the column of a frame is the column of the call or of the `throw`, and a person needs the line only.
- A second stage link for the problems panel. Rejected in D5: two links per page double the traffic, and their states can differ for a short time.
- A row for each fault of the workbench scripts (the callout `ScriptFault` of the page). Not in scope: #1671 adds the scripts of the workbench project.

## Open work in the same files

- #1636 gives `ProductProblem`, `joinProblems`, `useProblems`, the dock, the group `problems` of the style guide, and the guide `docs/milestones/manual-game-creation-r1.md`. Apply this change after #1636 merges. Read the merged code first: when a name of D9 of #1636 changed, use the merged name.
- #1637 (script load problems) owns the key `scripts` and the row of a reload fault (its D6). This change adds no row for `reloadError`. Its section of the milestone guide stays apart from the section of this change.
- #1638 (view problems) changes `useProblems(port, pageLists?)` and adds a page list. When #1638 merged first, add the run list as one more page list. When this change merges first, add the parameter `pageLists` as #1638 gives it.
- #1635 (a product view draws outside the stage) and #1652 (two words for one run state) change `Page.tsx`, `RunTool.tsx`, and `run-state.ts`. D5 moves `useStageLink` from `Content` to `Page`. When one of them merged first, keep its code and move only the call. This change does nothing for these bugs.
- #1640 (a selected row leads to the thing) uses the thing of each row of this change.
