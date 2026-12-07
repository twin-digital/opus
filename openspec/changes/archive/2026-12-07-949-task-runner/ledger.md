# Ledger of 949-task-runner

Plan: `openspec/changes/949-task-runner/tasks.md`. Sublead 1 runs Tasks 1 to 3. Tasks 4 to 8 wait for #956.

## Setup

- 2026-12-05: branch head 18e18887. Merged `origin/main` bba93583 (no conflict) at 7026bfd7. Install and builds pass.

## Pre-flight

| Pair or task | Shared                                                          | Result                                                               |
| ------------ | --------------------------------------------------------------- | -------------------------------------------------------------------- |
| T1 to T2     | `isTask`, `taskOptions`                                         | T2 consumes the T1 exports. No conflict.                             |
| T2 to T3     | inputs, part `tasks`, `update/src/index.ts`, `update/README.md` | T3 adds to the files of T2. No conflict.                             |
| T1           | own files                                                       | Tests 1.1 match the code of 1.2 and 1.3.                             |
| T2           | own files                                                       | 2.4 touches `construct-manager` proxy; filter `...update` covers it. |
| T3           | own files                                                       | 3.3 needs a break run of the rewind check. Matches the brief.        |

## Tasks

- T1: base 7026bfd7. Implementer 1 stopped on an API limit before its report. WIP commit e0e02c80. Merged `origin/main` 188e9f77 at b160546e (no conflict). #1231 is archived; it changed the main spec `wishem/distribution/product-process`, which the Task 7 delta modifies. Implementer 2 continues from the WIP.
- Lead check (#951 planner): no task, design section, or spec requirement of the plan makes the hub or the link refuse `tasks/result`, `tasks/progress`, or `tasks/interrupt` from a source other than `task-runner` (for example a link page). `apply` of a model subsystem gets `source` (hub.ts:404); no update code checks it except `scripts-port.ts` for its own inputs. Not covered; reported to the lead. No plan change.
- Task 1: complete (commits 7026bfd7..f92e8591, review approved, T1-M1 deferred). Hook in `scripts-import-hook.ts`, registered from `read-sources.ts` (plan named `node.ts`; same effect).
- Task 2: complete (commits 15cbbfeb..62becc1b, 1 fix round, re-review clean). Fix touched `script-host/process.ts` (not in the file list; D3 needs it). Implementer choice: one mark per component in one input, the first event wins (the spec does not say; it follows "one task at a time"). Refusal texts of the task inputs are not in the spec. Also edited `workbench-app/src/test/stage.ts` for types. No changeset yet (Task 8 adds them).
- Task 3: complete (commits fcca85cf..1142de46, 1 fix round, re-review clean). `TaskSignal` (from scripts) in place of `AbortSignal` in `TaskExecutor` and `TaskServices` (the package has `types: []`; D6 allows it). `runTask` finds the store as the state part that holds the component. Three redundant guards of the runner stay (no test can fail them). The implementer left a wait monitor in the background (killed).
- Next: Task 4 waits for #956. A new sublead starts at Task 4 from this ledger.
- Setup 2 (sublead 2): merged `origin/main` 067484d0 (#956 PR #1270 and others) at 3e46761d; one trivial conflict in `scripts/src/types.ts` (two imports), no requirement changed. Plan commit df0724fa: A1 (the link refuses `tasks/result`, `tasks/progress`, `tasks/interrupt`; in `serveHub`, step 4.2a, spec requirement), A2 (one mark per component, refusal texts), #1272, test guide views, A3/A4/A5/A7 notes in tasks.md.
- Task 4: complete (commits cb716cfb..31537cfd, review: 1 fix round; re-review has T4-I3). Two Important findings are escalated (T4-I2 targets, T4-I3 core imports the hub): a stop for the lead. Tasks 5 to 8 not started.
- Task 5: complete except T5-I1 (commits ab8f3871..af3cfa3c, 1 fix round, re-review: one Minor deferred). `targets` reach the task process by an `init` message after the fork (the plan names no mechanism). T5-I1 (T2-M2) is real: a design choice, escalated. The runner attaches before `attachScripts`. Tasks 6 to 8 not started.
- Task 5 fix round 2 (rulings E5, E6, E8): commit 61a3134d, re-review approved (two Minors). T5-I1 fixed; T1-M1 fixed; T2-M1 rejected. Task 5 complete.
- Task 6: complete (commits a46c5370..79a0edc6, 1 fix round, re-review clean). The limit of task-bytes-add is read as the answer time answerMs; the answer message is task-bytes-answer (design text updated).
- Task 7: complete except T7-I2 and T7-I3 (commits ecaf6fa4..31e9510e, 1 fix round, re-review clean). A3: the product-process delta changes no main text beyond its intent, but conflicts with the unmodified requirement 'gives the byte index of the build' (no bytes.json, no index); the code applies an empty index only when a script has a task. Sublead 2 ends after Task 7 (4 tasks). Next: Task 8 (needs rulings on T7-I2, T7-I3, the A3 conflict, T7-M2).
- Setup 3 (sublead 3): merged `origin/main` (#950, PR #1281) at 06d4dab5, no conflict. Install and builds pass.
- Task 7 fix round (rulings E9 to E12; commits 96e97359..8a80aa89): T7-I2, T7-I3, T5-M6 fixed; A3 conflict fixed by a MODIFIED requirement; re-review found T7-I4 and Minors, fixed in 8a80aa89 (breaks shown by the fixer, no third re-review: tests and text only). Dependents `command` and `@thrashplay/wishem` pass on Node.js 26. Next: Task 8.
- Task 8: complete except T8-M4 to M8 (escalated: three guide text faults and one diagram choice; commits b93f86f0, 044f2fec, 02a9cdb6, 1 fix round, re-review clean). Page steps 4 to 7 of the hand guide wait for #1275. Task 8 text fix T8-M9 by the sublead. All Tasks 1 to 8 done; final review, break-tests and archive stay with the lead.
