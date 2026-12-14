# SDD ledger — plan: openspec/changes/2332-image-pipeline-core/tasks.md

Worktree `.claude/worktrees/2332-apply`, branch `2332-apply` off `origin/main` 78a524990.
Review files: `.superpowers/T<n>-review.txt`. Triage: `triage.md`.

## Pre-flight

| Tasks         | Interface or file                                                     | Found                                                              |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1 and 2       | `stageMark`, `StageSidecar`, `StagePicture`                           | match the design "Interfaces"                                      |
| 1 and 5       | `stage()`, `scripts/src/node.ts`, `src/digests.ts`                    | no conflict                                                        |
| 2 and 3, 4, 6 | `readPipeline`, `componentMark`, `builtInDefinitions`, `src/index.ts` | match; each later task only adds exports                           |
| 3 and 6       | `actions`, `runPlan`, `PipelineHost`                                  | match                                                              |
| 4 and 7       | `attachPipelines`; `render.mjs` images                                | match; each task runs `render.mjs` again after its merge of `main` |
| 5 and 7       | `stagesFolder`, `builtInScripts`                                      | match                                                              |
| each task     | its own tests against its own code and files                          | agrees                                                             |

The scan found no conflict.

## Task 1

- Implementer: commit b185e4d54, status NEEDS_CONTEXT. No task review yet. Report `.superpowers/T1-report.md`.
- STOP (plan gap, lead rules): `stage()` cannot read `each`, `state`, or the prop names of the sidecar at run time. So the `each` rule of D14 is not built, and `made` holds the state props and omits unset settings.
  - Option A (recommended by the implementer and the sublead): `update/src/run-task.ts` puts `script.stage` and the prop names in the task context. The signature of `stage()` does not change. It changes `nodejs/wishem/update`, which no task names.
  - Option B: `stage(make, { each, state })`. It changes "Interfaces" and repeats the sidecar.
- Open for Task 2: the task IPC drops unset settings, so `componentMark` and the run must agree on unset props (spec: `null` for no value).
- Open for Task 7 or the gate: `product-build/src/build/module-check.ts` can reject `fast-png` in a built product (not verified).
- Outside this change (#2335): `Generate` gives the notes `prompt`, `references`, `from`, `price`, which are reserved.
- Ruling: R1 to R13 of the lead (`/workspace/.agent/wishem/reports/2332/ruling-t1.txt`) applied to `design.md`, the spec `stage-contract`, and `tasks.md` (steps 1.6 and 1.7). Task 1 goes back to a new implementer.
- Implementer 2: `75d628a5a` (step 1.6), `bb9d1340a` (step 1.7). Report `.superpowers/T1-report2.md`.
- Task review: 0 Critical, 1 Important, 4 Minor (`.superpowers/T1-review.txt`, `triage.md`). No fix round.
- STOP (plan gap, lead rules), T1-I1: a run of an `each` stage with a `problem` writes `taken` with the full input, so the next run does not retry the failed pictures and clears `problem`. No stage of #2332 has `each`. T1-M1 is a second conflict of the `each` rules (`add: true` after a changed setting).
- Next: after the ruling, fix T1-I1 and re-review it, then Task 2.
- Sublead 2: rulings R14 and R15 applied (941535e12), fix 10c1b21e7, re-review 0 Critical, 0 Important, 1 Minor (`.superpowers/T1-rereview-review.txt`). Task 1 is complete.
- Outside this change (#2333): design.md:51 shows no run button for an automatic `each` stage with `failed` pictures and a problem.

## Task 2

- Implementer: 606583b0a, report `.superpowers/T2-report.md`. Task review: 0 Critical, 2 Important, 4 Minor (`.superpowers/T2-review.txt`). No fix round. The task code has no finding of its own above Minor.
- STOP (plan gaps, lead rules): T2-I1 (R6 never stops after a failed `Result` run; rule before Task 4) and T2-I2 (`docs-check` red until `@thrashplay/wishem` depends on `image-pipeline`; the review recommends to add the dependency now).
- Next: after the ruling, fix T2-I2 (and re-review), then Task 3.
- Sublead 3: rulings R16 to R18 applied (1323d82c8), re-review 0 Critical, 1 Important, 2 Minor (`.superpowers/T2-rereview-review.txt`). Task 2 is complete.
- STOP before task 4 (plan gap, lead rules), T2-I3: the event `run` of R2 has no `size`, so a failed R2 run of `Result` leaves `settled` false while `sized` matches. The review recommends: `read.ts` needs the event `size` only when `sized` differs, and D6 and run-rules give the R2 wording. Task 3 does not depend on it.

## Task 3

- Implementer: 60065a326, report `.superpowers/T3-report.md`. Task review: 0 Critical, 2 Important, 5 Minor (`.superpowers/T3-review.txt`). Fix of T3-I2: a200491d1, re-review 0 Critical, 0 Important, 1 Minor (`.superpowers/T3-rereview-review.txt`). Task 3 is complete but for T3-I1.
- STOP (plan gap, lead rules before task 6), T3-I1: `newImageAsset` with `name` is refused when the product has no field `Name`, and a `wishem new` project has none. The review recommends the kinds `componentType` and `field` in `NewId`, then `product/set-asset-name` after `add-asset`, with a test.
- For the briefs of tasks 4 and 6: `copyBytes` must accept a hash that only the workbench holds.
- Next: rulings for T2-I3 and T3-I1, then tasks 4 to 7. Task 5 depends on neither ruling.
- Sublead 4: rulings R19 and R20 applied (6fd2ba295). R20 fix of Task 3: fd9a2122b, re-review 0 Critical, 0 Important, 2 Minor (`.superpowers/T3-r20-rereview-review.txt`). Task 3 is complete.

## Task 4

- Implementer: 284bb483c, report `.superpowers/T4-report.md`. Task review: 0 Critical, 1 Important, 8 Minor (`.superpowers/T4-review.txt`). Fix of T4-I1: b8d8ea291, re-review 0 Critical, 1 new Important (T4-I2), 0 Minor (`.superpowers/T4-rereview-review.txt`). Task 4 is built.
- STOP before task 6 (design choice, lead rules), T4-I2: the inputs of the reconciler count as later changes, so a plain undo of a wish is refused (`agent/src/runner/undo.ts`), against the spec `wishem/agent/tool-server`. The review recommends that the undo does not count the inputs of the reconciler, in Task 6 or Task 7, with a test. Task 5 does not depend on it.

## Task 5

- Implementer: 21d59e89a, report `.superpowers/T5-report.md`. Task review: 0 Critical, 2 Important, 2 Minor (`.superpowers/T5-review.txt`). Fix of T5-I1: 80a1b4a65, re-review 0 Critical, 1 new Important (T5-I3), 0 Minor (`.superpowers/T5-rereview-review.txt`). Task 5 is built.
- STOP before task 6 and task 7 (design choices, lead rules):
  - T4-I2 (above): the undo of a wish and the inputs of the reconciler.
  - T5-I2: Node.js does not load a `.ts` file under `node_modules`, so an installed workbench cannot start with `stagesFolder`. Design D7 needs an amendment for step 7.1 or 7.2.
  - T5-I3: with `builtInScripts`, the set digest holds the built-in scripts and `codeDigests` does not. The undo of code by a rewind and the replay of a record stop working when task 7 passes the option. Compare the two in one kind, with a test (a fix of task 5, or a step of task 7).
- Next: the rulings, then tasks 6 and 7.
- Sublead 5: rulings R21 to R23 applied to the plan (59c942e63). Task 5 fix round 836fffb8e (R22, R23), re-review 0 Critical, 0 Important, 2 Minor (`.superpowers/T5-r22-rereview-review.txt`). Task 5 is complete. R21 is step 6.0 of Task 6.

## Task 6

- Implementer: d4183a56c (step 6.0, R21) to 23a731d88, report `.superpowers/T6-report.md`. Task review: 1 Critical, 2 Important, 2 Minor (`.superpowers/T6-review.txt`). No fix round.
- STOP (design choice, lead rules), T6-C1: a byte storage sends `bytes/add` with the source `files`, which the undo counts as a later change. A plain undo of a pipeline wish is refused, and with the reconciler attached also the undo of a wish that only calls `addAsset`. Two tests are `it.skip` in `agent/src/tools/pipeline.test.ts`. The review names one option: `laterChanges` does not count `bytes/add`.
- Open for the fix round after the ruling: T6-I1 (refuse the setting `target` in `setStage`), T6-I2 (narrow the filter `includes('png')` in `check-program.test.ts`; a fault of Task 1), and the two skipped tests.
- For Task 7: give `stageTypes` to `startToolServer` (a new option of Task 6).
- Next: the ruling, the fix round of Task 6 with its re-review, then Task 7.
- Sublead 6: rulings R24 to R26 applied, fix 6056ab9d7 (`.superpowers/T6-fix-report.txt`). Re-review: 0 Critical, 2 Important (T6-I3, T6-I4), 1 Minor (`.superpowers/T6-rereview-review.txt`). T6-I3 text fix 0247c5b10, no re-review (text only). Task 6 is complete but for T6-I4.
- STOP before task 7 (design choice, lead rules), T6-I4: with the reconciler attached, `lastStep` (`agent/src/changes/last-step.ts`) gives the write of the reconciler as the last change that no wish made. The undo of the change bar removes only that write, and the reconciler makes it again. Task 7 attaches the reconciler.
- For Task 7 also: give `stageTypes` to `startToolServer`, and add the pipeline tools to `nodejs/wishem/CLAUDE.md`.
- Next: the ruling for T6-I4, then Task 7.
- Sublead 7: ruling R27 (T6-I4) applied to the plan: step 7.0 of Task 7, design D6, and the delta spec `change-undo`.

## Task 7

- Sublead 7: Task 7 is built, `58d4d5906` to `8d7f0ca27`, report `.superpowers/T7-report.md`. It has no task review. The owner holds PR 2347, which stays a draft.
- Not done: the task review of Task 7 and its fixes, the task boxes 7.0 to 7.5, the PR body (it names tasks 1 to 6), the break-tests, the gate, the final review, the UI runs, and the merge.
- For the lead: the test guide of `design.md` fails at steps 3 and 10 as written, because `runStage` refuses `Result` while the reconciler runs it. Also open: the two definition files that a checkout start writes into `workbench/model/definitions/`.

## Rework (plan of PR 2359, Tasks 8 to 15)

- Sublead 8 (brief `sublead-2332h.md`, sublead sonnet). "Before Task 8" done: merged `origin/main`, took the plan files of `main`, kept `ledger.md` and `triage.md`.
- The old Task 7 has no task review. The reviews of the rework tasks cover its parts.
- Task 8: complete (da73a5351, task review 0 Critical, 0 Important, 2 Minor, `.superpowers/T8-review.txt`). `update/src/run-task.ts` and `agent/src/tools/query.ts` needed no code change.
- Task 9: not started, no code (`.superpowers/T9-report.md`).
- STOP before task 9 code (plan gap, lead rules):
  - `ProductPanel.tsx` gives `FieldRow` no texts for `component-list`, so each item shows `Not found` in the page. No task names the file.
  - The `groups` of the select omit a target that does not meet `requires`. The spec gives `Not found` only for an item with no target.
  - The spec gives no text for the button of the open list. `LongListLine` says `Show the last 8`, which is false for a list of the first 8.
  - Proposal of the implementer: add `component-field.ts`, `ProductPanel.tsx`, `EntityInspector.tsx`, their tests, and `LongListLine.tsx`. `FieldRow` gets the text of each item as a prop. The open text is `Show the first 8`.
  - Also for the ruling: a live value shows `Saved value` with no `Keep live value`. The axe test of step 9.2 is Playwright and runs only in CI.
- For Task 14: `agent/README.md` still says "ten field types" (T8-M1).
- Sublead 9 (brief `sublead-2332i.md`): rulings R28 to R31 (R1 to R4 of `2332-t9-rulings.txt`) applied to `tasks.md` (Task 9 files, step 9.1a) and the delta spec `product-panel`.
  - R28: Task 9 also changes `component-field.ts`, `ProductPanel.tsx`, `EntityInspector.tsx`, `LongListLine.tsx` (and tests); `componentListView` gives the item texts to `FieldRow`.
  - R29: an item with an unmet requirement shows `optionText` of its target; only `no-target` shows `Not found`.
  - R30: the row shows the first 8 items; the open button is `Show the first 8`.
  - R31: in the run mode, a different live value shows `Saved value: <n> items` with no `Keep live value`.
- Task 9: complete (2a74f54b1, task review 0 Critical, 0 Important, 4 Minor, `.superpowers/T9-review2.txt`). The package test ran in 4 shards, all pass. A full run in one command does not fit 140 s.
- For the gate: a full `workbench-app` test run leaves two untracked definition files in `workbench/model/definitions/` (Task 15 adds them).
- Task 10: complete (8d73b11e5, task review 0 Critical, 0 Important, 3 Minor, `.superpowers/T10-review.txt`). The 4 `workbench-app` shards pass after the commit.
- For Task 15: the replay helper `src/test/replay-record.ts` has no `isPerson` (T10-M2).
- For the lead: the gate is not authentication. A link client chooses its source ID (D15). View code can send with no user action until #2333.
- Task 11: built (db5479f0a). Task review: 0 Critical, 3 Important, 3 Minor (`.superpowers/T11-review.txt`). Fix of T11-I3: e25a14805, re-review 0 Critical, 0 Important, 1 Minor (`.superpowers/T11-rereview-review.txt`).
  - Ruling (sublead): T11-I1 and T11-I2 go into Task 12 as required tests. Task 12 replaces the code (`remember()`, the last try of D6). D4 and D6 give the correction. Their triage lines follow the review of Task 12.
  - Not in scope: the part `code` has a total limit of 4194304 bytes and the loader checks each file only. A large scripts folder can give two code hashes (T11 fix report).
- Task 12: built (5e2a4dc08). Task review: 1 Critical, 0 Important, 3 Minor (`.superpowers/T12-review.txt`). No fix round. T11-I1 is closed. T11-I2 is open.
- STOP after Task 12 (Critical, design choice, lead rules), T12-C1: in a real workbench, the reconciler sends its run before `update/reload`. The old code runs, the new source hash counts as the last try, and the stage does not run the new code (`image-pipeline/src/reconciler.ts`, `run`). The literal rule of D6 gives this fault. The review names two options: the last try also holds the `digest` or `version` of the task entry, or `update/reload` clears the last try of the changed scripts. Probes: `.superpowers/t12probe/`.
- State at the stop: `agent`, `workbench-app`, and the stages-folder test of `workbench-archive` are expected to fail until Tasks 14 and 15. Tasks 13 to 15 are not started. The PR body does not give the final model yet.
- For the lead: `settled` is `true` between a code change and the new run. Task 12 took three refusal texts of Task 13.
- Sublead 10 (brief `sublead-2332j.md`): merged `origin/main`. Ruling R1 of `2332-rulings-t12.txt` (T12-C1, T11-I2) applied to design D6, the delta spec `run-rules` (the last-try and `settled` requirements), and `tasks.md` (new step 12.5; the old step 12.5 is 12.6): the last try is the pair (source hash, `digest` of the part `update`), and `stoppedAtMark` requires that digest.
- Task 12 is complete: fix 9efe961cc (step 12.5, report `.superpowers/T12-fix-report.txt`), re-review 0 Critical, 0 Important, 2 Minor (`.superpowers/T12-rereview-review.txt`).
- For Task 14: `agent/src/tools/pipeline.ts` (`stateOf`) must pass `digest` of the part `update` (`PipelineState.digest` is required).
- For the lead: step 12.5 (b) says `settled` is false before the reload; R1, D6 and the delta spec give true, and the test asserts true. After `update/reload-failed` or a refused run, a stage can stay not settled until a new load or a source change.
- STOP before task 13 (plan gaps, lead rules), no code (`.superpowers/T13-report.md`): G1 `readPipeline` has no asset paths for the `<file>` of "a stage in two pipelines"; G2 `stageTypesOf` leaves out a sidecar with no key `stage`, which D1a makes a stage (also: a type with no script); G3 no problem text for an empty stage name. Tasks 14 and 15 depend on task 13.
- Sublead 11 (brief `sublead-2332k.md`, sublead sonnet): rulings R1 to R4 of `2332-rulings-t13.txt` applied to design.md, the delta specs `pipeline-model` and `actions`, and `tasks.md`. R1: `PipelineState.files` gives `<file>`. R2: `StageType.offered`; a type with no script is not a stage. R3: an empty name, or only white space, is refused (`The name of a stage is empty.`). R4: step 12.5 (b) and step 14.1 text. This answers the "For Task 14" line (`digest`) and the "For the lead" line (`settled`) of Sublead 10. A tool or a page that lists stage types filters on `offered` (Task 14, #2333).
- Task 13: complete (391c946c8, task review 0 Critical, 0 Important, 5 Minor, `.superpowers/T13-review.txt`). No fix round.
- For the lead: D1a and the spec `pipeline-model` do not say that a pipeline whose asset is gone claims no stage. The code and the review accept it.
- For Task 14: `addStage` of `agent/src/tools/pipeline.ts` finds a type by label among all `stageTypes`; filter on `offered` (R2).
- Task 14: built (cd8a552ed, report `.superpowers/sdd/tasks/task-14-report.md`), but not complete. No task review yet. Steps 14.1, 14.3, 14.4, 14.5, and the `keepOutput` part of 14.2 are done. `agent` typecheck, lint, and test pass.
- STOP in Task 14 (design choice, lead rules), step 14.2: `runStage` must ask "with the question path of `addPackage`", but `agent/ask`, `PackageRequest`, the limit of 20 requests, and the card ("Add <name> to the <side>?") hold only a package request. The plan has no delta spec for `wish-list` or the wish box, and no file of them. Open: the payload of a run question, its limit, the card and the answered line, and then `workbench-app/scripts/call-tools.ts`.
- State at the stop: `runStage` starts a paid run with no question, while the guide and the system prompt say that it asks. Task 15 is not started. The PR body does not give the final model yet.
- Sublead 12 (brief `sublead-2332l.md`, sublead sonnet): rulings R1 and R2 of `2332-rulings-t14.txt` applied to `tasks.md` (Task 14 files, steps 14.2 and 14.5), design.md (D1a, D13, D15, "UI", "Package Impact"), and the delta specs `wish-list`, `wish-box`, `tool-server`, and `pipeline-model`.
  - Ruling: R1 of `2332-rulings-t14.txt`: `runStage` asks with `agent/ask` of the kind `run`, the card of the wish box, and `agent/approve`. The limit of 20 counts both kinds. This closes the STOP in Task 14.
  - Ruling: R2 of `2332-rulings-t14.txt`: a pipeline whose asset is gone claims no stage. The code already does this. No code change.
- Task 14: step 14.2 and the UI test run of 14.5 are done (f5fca72a1, report `.superpowers/sdd/tasks/task-14b-report.md`). The first implementer of this step stopped partway, and a second one finished it. Task review: 0 Critical, 1 Important, 2 Minor (`.superpowers/T14-review.txt`). No fix round.
- STOP after the review of Task 14 (design choice, lead rules), T14-I1: an approval is not bound to what the designer was asked about. A joined `runStage` call sends `update/send` with no new question after the price, the script code, the stage settings, the `values`, or the asset file changed (`agent/src/tools/pipeline.ts`, `runStage` and `answerRun`; `OpenRun` in `src/tools/types.ts`). Ruling R1 (d) joins by `asset` and `stage` only. Open: what `OpenRun` keeps, and what a call gets when it differs while the old request waits or is allowed.
- For Task 15: the typecheck of `workbench-app` fails on `src/e2e-server.modes.test.ts:10` (`RESULT_TYPE`, removed in 5e2a4dc08). `src/start.image-pipeline.test.ts` still uses `Result` and `setAssetSize` (step 15.1). Task 15 is not started. The PR body does not give the final model yet.
- For the gate: the three new specimens of `WishBoxSpecimens.tsx` change the `components-wish-box` baselines (`ci-baselines.mjs`).
- Sublead 13 (brief `sublead-2332m.md`): Ruling: R1 of `2332-rulings-t14b.txt`: an approval applies only to the run of its question (component, stage, file, price, source hash, values); on a difference, no input, the approval is spent, an error result, and the next call asks again. This closes the STOP of T14-I1.
- Task 14: complete. Fix of T14-I1: 8d38d22e0 (step 14.6), re-review 0 Critical, 0 Important, 2 Minor (`.superpowers/T14-rereview-review.txt`).
- Task 15: built (66871bf99 to 13983e092, report `.superpowers/sdd/tasks/task-15-report.md`). No product code change.
  - Ruling: two tests that Tasks 13 and 14 broke are part of step 15.5 (`workbench-app/src/pipelines.test.ts`, `workbench-archive/tests/agent-packages.guide.test.ts`) — the step needs them to pass, D1a gives the expectation, and both edits are in tests only — if wrong, revert ac1ba4ad3.
  - Task review: 1 Critical, 2 Important, 2 Minor (`.superpowers/T15-review.txt`). No fix round.
- STOP after the review of Task 15 (Critical, lead rules), T15-C1: the definition files of `File` and `Pipeline` in `workbench/model/definitions/` (step 15.2) break 2 tests of `@thrashplay/wishem-workbench` (`model.test.ts`, `start.test.ts`) and 6 tests of `@thrashplay/wishem-command` (component type counts). Also open: T15-I1 (`docs/designer-guide.md:372`) and T15-I2 (step 12 of `start.image-pipeline.test.ts`).
- For the gate: `agent-packages.guide.test.ts` of `workbench-archive` was changed and not run (`test:ui`). Run also each `test:ui` test that reads the repository workbench model.
- Sublead 14 (brief `fix-2332-t15.md`): the rulings of `2332-rulings-t15.txt` are applied.
  - Ruling: R1 (T15-C1): the tests of `workbench` and of `command` count the two new definition files. `tasks.md` Task 15 names the files (Files and step 15.2).
  - Ruling: R2 (T15-I1): `docs/designer-guide.md` gives the text of `design.md` about the size.
  - Ruling: R3 (T15-I2): step 12 of `start.image-pipeline.test.ts` compares the status and the file hashes of `workbench/model` before and after the start. T15-M1 is corrected.
  - Ruling: R4: keep ac1ba4ad3.
  - For the lead: the lint of `workbench` fails on `model/definitions/ct_86f06e9d-5c41-48e8-88ae-4010db68521d.json` (step 15.2): the form of the store and the form of Prettier differ for `accept`. A probe shows that a start does not change the file in the form of Prettier. Not changed.
- Gate: the definition file `ct_86f06e9d-...json` of `workbench/model` has the form of Prettier, so the lint of `workbench` passes. `start.image-pipeline.test.ts` passes (2 tests).
