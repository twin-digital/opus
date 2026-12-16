# Design record

This file holds the text that no implementer needs: the outline, the decisions that were not taken, and the open work in the same files.

## The outline

- Base: `origin/main` `bf7c221ef`. #1636 (the problems panel) and #1638 (the rows of the views) are merged.
- Parts: the line of a fault in `update`; the rows of the run on the page in `workbench-app` (pure functions, one hook, one stage link for the page); the specimen of the style guide and the documents; the browser test guide with a new fixture product, and the section of the milestone guide.
- Seams: `ScriptFault.line` (update to page, through the part `update` of the stage link); `runProblemRows` and `useRunProblems` (stage link and workbench parts to rows); `useProblems(port, pageLists)` of `src/tools/problem-sources.ts` (rows to the panel); `withRunFailure` (the row of the run state `Failed` after the join).
- Tasks:
  1. The line of a fault (`update`).
  2. The rows of the run on the page (`workbench-app`; needs 1 for the type only).
  3. The style guide and the documents (needs 2).
  4. The browser test guide and the milestone guide (needs 1 and 2).
- Dependencies: no open change is a blocker. #1637 is planned (PR #1646, not merged) and owns the row of a failed load of the scripts.
- Size: 4 tasks, one change. Task 1 can merge alone, but it shows nothing to a person: the line is only visible through Task 2. So rule 2 of "The size of a plan" gives no decomposition.

## The decisions that were not taken

- Rows from `taskResult` of the part `update`. Rejected in D4: `taskResult` holds the outcome of the last input only, so the row leaves at the next tick.
- A row for `reloadError` of the part `update`. Rejected in D7: D6 of #1637.
- The line in the workbench process, from a second read of the stack text. Rejected: the stack exists only in the process that ran the handler, and the stack text must not go to the page.
- The line in `scripts` (a new export `errorLine`). Rejected: only the update subsystem needs it, and the update subsystem knows the name of the script. One package fewer.
- The column of the throw. Rejected in D1: the column of a frame is the column of the call or of the `throw`, and a person needs the line only.
- A second stage link for the problems panel. Rejected in D5: two links per page double the traffic, and their states can differ for a short time.
- One function for the failed tasks of the workbench and of the product. Rejected: `workbenchTaskRows` reads the part `tasks` of the workbench port and has no thing; the rows of the run have a thing and a file. The two share `TASK_STOPPED` of `update`.
- A delta of the capability `wishem/workbench/problems-panel`. Rejected: #1638 put the rows of the views in their own capability `wishem/workbench/view-problems`, and this change follows that form with `wishem/workbench/run-problems`.

## Open work in the same files

- #1637 (script load problems, plan PR #1646) owns the key `scripts` and the row of a reload fault (its D6). This change adds no row for `reloadError`. Its section of the milestone guide stays apart from the section of this change.
- #1640 (a selected row leads to the thing, plan on `main`) lifts the joined list from `BottomDock` to `Page`, and uses the thing of each row of this change. When #1640 merged first, give `runRows` and `failure` to the place where `Page` calls `useProblems`.
- #1641 (filters, plan on `main`) changes `ProblemsPanel` and the dock. When it merged first, keep its code and add only the page list of the run.
- #1657 (live values in the inspector) gives the stage link to `ProductTool` as the prop `stage`. D5 moves only the call of `useStageLink`; the prop stays.
- #1671 (the problems of the workbench scripts) is a different source. This change adds no row for a fault of a workbench script.
- #1058 (Bug) touches the fault of a handler in `update.ts`; this change does nothing for it. No other open Bug touches these files.
