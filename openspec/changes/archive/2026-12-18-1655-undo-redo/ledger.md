# Ledger

Plan of #1655.

## Decisions of the planner

- Ruling: one change with 6 tasks. The mark and the walks have no use without the runner and the bar, so no part merges alone. Cost if wrong: one more final review.
- Ruling: a step is one change input, one closed group of `changes/group` marks of one source, or one wish (D3). Cost if wrong: the walk of `lastStep`.
- Ruling: the rewind of an undo carries `step: 'undo'` and `redo`, the input before the request; a redo is a rewind with `step: 'redo'` (D1). Cost if wrong: the form of `RewindPayload`.
- Ruling: `update/send` and `tasks/` stop the undo with the limit `result` (FR-M3 of #2070). Cost if wrong: one row of the class table.
- Ruling: the page sends `agent/undo` for a wish step; the agent runner marks its rewind (D8, D9). Cost if wrong: one send path of the tool.
- Ruling: the bar of #1591 gets a second `Button`; the buttons name the step; no new token. The autonomous flow decides the look with no visual companion. Cost if wrong: the text of two buttons.
- Open owner decisions with recommendations: design.md "Open owner decisions".

## Apply

- Task 1: code done and reviewed (uncommitted work committed on 1655-apply, not pushed). Open: T1-I1 (report has no 5-run lines; reviewer ran 5 plain runs, all pass; 2 runs under load missing). Needs a ruling report for the fixer. Tasks 2 to 6 not started.
- Task 2: done, reviewed (T2-M1 deferred). Typecheck of agent fails in attach.ts and change-list.ts until Task 4.
- Task 3: done, reviewed (T3-M1, T3-M2 deferred).
- Task 4: implemented and reviewed, committed. OPEN: T4-I1 (stale next in redoNext of start.change-undo.guide.test.ts; fix: wait for next.seq === action.rewind like undoLast; needs a ruling report, then fixer, then re-review). workbench-app typecheck/lint fail only in ChangeUndoTool (Task 6). check-change.mjs run --lint-test not run before this push for that reason. Tasks 5 and 6 not started.
- Task 4: T4-I1 and T4-I2 fixed (guide test waits), re-review clean. Tasks 5 and 6 not started (4-task cap of the run).
- Task 5: done, T5-I1 fixed (commit c0f99fb10), re-review clean, T5-M1 deferred. Task 6 not started.
- Task 6: implemented (cc32c0ad3) and reviewed. OPEN: T6-I1 (start.asset-tools.guide.test.ts expects 5 inputs, gets 8 from changes/report of Task 4; fix: filter changes/report in the test) and T6-I2 (add a patch changeset line for @thrashplay/wishem-workbench-archive). Both need a ruling report, then fixer, then re-review. Then: check-change.mjs run --lint-test, push, retitle PR. Nothing pushed since Task 4.
- Task 6: T6-I1 fixed (d7edc478f), T6-I2 invalid by ruling r4. OPEN: T6-I3 (workbench-app typecheck: ProductTool.pipeline.test.tsx line 272 submit is vi.fn(() => ...) but refuseFirst takes (message: unknown); fix: type it vi.fn((_input: unknown) => ...); needs a ruling report, then fixer, then re-review). Then check-change.mjs run --lint-test, push (gh credentials unchecked), retitle PR 2699 to "feat(wishem): undo and redo of each change by hand" (draft).
