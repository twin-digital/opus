# Ledger

Plan of #1616, draft PR #1632.

## Rulings of the plan review

- Ruling: R1 (F1): O checks the conditions of D3 after its clock stops, and answers `busy` when one is false. The check in O has no window.
- Ruling: R2 (F2): a failed restart clears the pending names. Only the next `scanned` sets them again.
- Ruling: R3 (F3): the new process submits no reload when its set digest equals the digest of the version of the part. Else it submits `update/reload` at the next version.
- Ruling: R4 (F4): the spec has no fixed time. The stage test waits at least 20 s.
- Ruling: R5 (F5): the watch of the new process, and of the old process at `thaw`, scans the folder once at its start.
- Ruling: R6 (F6): Task 4 tests the bytes and the paused time at the process level.
- Ruling: R7 (F7): Task 2 needs Task 1. Task 2 names the tests that fail until a later task.
- Ruling: R8 (F8): D7 stays. The review issue of the milestone records it.
- Ruling: R9 (F9): the link server of the old process closes with no stop of the hub.
- Ruling: R10: the first scan after `thaw` or `busy` sends no `scanned`. The watch of the old process scans at `busy`, the pending names stay, and Tasks 3 and 4 test this. Without this, R2 and R5 together repeat a failed restart with no end. Cost if wrong: a save in the restart window waits for the next save to start the restart.

## Apply

- Main differs from one delta: the requirement `A scripts folder in a project` is separate on `main`. The delta of `A process that loads the scripts of a project reads the packages of its side` now has the text structure of `main`.
- Ruling: R11: D2 names `sidePackageFolders`, which does not give a folder that the process cannot read. The product text uses the condition of the workbench text on `main` (`deniedFolder` and `linkedPackageFolders`).
- Task 1: done (d3bbbbed3). Review: 1 Minor, fixed (text only).
- Task 2: done (6078ce9c3). Review: 1 Minor, fixed (text only). Two changesets (`1616-play-slot-read-paths`, `1616-task-relay-running`); Task 7.3 must not repeat them or `1616-new-package-in-play`.
- Note for Task 7: `docs/designer-guide.md` says that a product script in `play` reads each package of `node_modules/.pnpm/` by its path. Correct that sentence.
- Task 3: done (ae0ff3540, 6c6399118, f8fa16e02, fix b07b217eb). Re-review clean. T3-M1 is follow-up #1719.
- Ruling: R12: `holdFreeze` holds the process after its clock and watch stop and before it checks its tasks and fault. The words "before the handling of `freeze`" of Task 4.1 mean this point. A test of Task 4 starts a task with an input during the hold.
- Ruling R8 of the review of #1721: D3, Task 4, Task 5, and the specs construct-manager and packages-panel use `packagesForNewProcess` and `linkedVersions`, and a load with no restart clears the product entries. Task 4 starts after #1721 merges and `main` is merged into this branch (keep both texts in `construct-manager/README.md`). Do not copy the version comparison into `launchers.ts`.
- Task 4: not started. No code and no commit.
- Notes for Task 4, from a read of the code, not tested: N needs a new `outsideLinks` result. After `waiting: true`, check the conditions again, or a task that ended during the restart waits for a save. D4 does not say what occurs when O does not answer `freeze`. A task that starts in O after the save can fail when its task process did not load the old script set.
- Merge of `main` after Task 3 checked: build, type check, lint, and tests of construct-manager pass. One restart test expected no `starting` message; corrected (5 runs pass). D4 step 1: `processStartMs` applies to N until `starting`, then `startMs`. Task 4 uses both limits for N.
- Task 4: code done (a311ad19c, fix bcb959413). Re-review: the fixes are clean. T4-M4 and T4-M5 are follow-up #1739. T4-I1 and T4-M2 are escalated, so Task 4 is not closed.
- Ruling needed (T4-I1): a `scanned` with names that comes during a restart that then fails is cleared by R2, so no retry starts until a further save. The spec says "The next load SHALL try again". Proposed: keep the names when such a `scanned` came after the start of the restart, and check again.
- Ruling needed (T4-M2): a `scanned` with no names keeps the earlier pending names (literal D3). Proposed: set the pending names at each `scanned`.
- Note for Task 5: `onProcess` is not called for the new process. Take the pid from `result.construct.pid`.
- Note for Task 7.3: Task 4 added the changesets `1616-launcher-restart` and `1616-restart-wanted-hook`.
- Seen in Task 4, not corrected: after a save that does not load, the first task of the old process gives no result.

- Ruling: R13 (T4-I1) and R14 (T4-M2): apply /workspace/.agent/wishem/reports/1616/1616-T4-rulings.txt (retry after a failed restart when a save arrived during it; set the pending names at each `scanned`).
- R2 -> final fix wave: done early, in the commit of R1 (same `scanned` handler).
- Task 4: done. R13 (T4-I1) and R14 (T4-M2) applied. Test B passes on the code before the fix by design; it fails when the launcher keeps the names after each failed restart.
- Task 5: done (4da487592, fix 1c582c538). Re-review clean except T5-M2 (follow-up #1752). `RestartResult` with `ok: true` has `subscribe`.
- For the final review (spec text): three spec scenarios say "saves `Count.ts`", but a save with no text change does nothing in `play` (D3).
- Seen in Task 5, a gap of the plan: when the earlier process does not thaw, the terminal shows "The earlier process runs." and then `failed`.
- Task 6: done (a3f3cfcf0, fix f54f5cb99). Re-review clean. Restart time in the UI test: about 730 ms from the save to the new link. `e2e-server.ts` calls `ensurePackageFolders` now.
- Task 7: implemented (814efd103), NOT reviewed, NOT pushed: the GitHub credentials are stalled (/creds/status says refresh-credentials is needed; human-only). Next: push, review Task 7 (the results of guide steps 1 to 6 are in .superpowers/t7-impl.txt), then the gate runner and the final review.
- Task 7: done (814efd103, fixes 98f4d5495, 32a8bb8f4). T7-M7 and T7-M8 are follow-up #1762. Guide steps 1 to 6 ran with real processes: all as expected, the text of step 6 is corrected in design.md.

## Rulings to ask

- Question (a), spec wording "saves Count.ts". Facts: three scenarios of the specs ("A changed version of a product package", "A changed version in a slot that play reads", "An install that returns a product package to the version of play") say "a person then saves `Count.ts`". By D3, a scan of the watch sends `scanned` only when the load ran, and a save that changes no text gives an equal digest and sends nothing, so `play` does nothing. The workbench scripts (#1721) act at such a save. Options: (1) write "changes `Count.ts`" in the three scenarios (the code and the tests stay); (2) make a scan with an equal digest send `scanned` after a version change, so `play` acts as the workbench scripts (a change of Task 3 and Task 4 code, and tests). Task 5 tests save a changed text.
- Question (b), plan gap in D4 step 5 and D6. Facts: when the earlier process O does not answer `serving` after `thaw` in `startMs`, the launcher kills O. The manager then prints `wishem: construct play did not start again: <message>. The earlier process runs.` and the `ended` of O gives `failed` for the construct. The first line is then false. The same two lines occur when O ends before the restart step. Options: (1) keep it and add the case to the failure table of D6; (2) for a restart that kills or loses O, print a different line (`... did not start again: <message>. The earlier process ended.`) and make `RestartResult` tell the manager; (3) print no `The earlier process runs.` sentence at all.
- Ruling: R15 (spec wording): the three scenarios say "a person then changes `Count.ts`"; the code stays (text only, per /workspace/.agent/wishem/reports/1616/1616-gate-rulings.txt).
- Ruling: R16 (the earlier process ended): apply the Do steps of R16 of /workspace/.agent/wishem/reports/1616/1616-gate-rulings.txt. A restart that fails after O ended prints "The earlier process ended." (`ended: true` in `RestartResult`).
- R15 and R16 applied (spec text; `ended: true` in `RestartResult`). Re-review of R16: clean except wording T8-M5, fixed as text.
- Ruling: R17 (text): the sentences of project-packages/spec.md and designer-guide.md name that an added package gives no restart with the read path `node_modules/.pnpm`, and a changed version does. Ruling: R18 (follow-up, the lead files it): a failed send of `thaw` before the close event of O shows "The earlier process runs." before `failed`. Ruling: R19 (text): the designer guide has the case "The earlier process ended." Ruling: R20 (follow-up, the lead files it): a play-test launch gets the text "Play starts again" for a new package. Source: /workspace/.agent/wishem/reports/1616/1616-final-rulings.txt.
