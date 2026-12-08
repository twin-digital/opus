# Ledger

Sublead apply1. Branch 951-task-status. Plan head 6ef93b01; merge of origin/main at bbf6b393 (95a77023: #949, #1275, #1284, #1290).

## Merge facts (plan facts that the merge makes false)

- #949 and #1275 are on main. Task 5 start condition holds. `@thrashplay/wishem-ui` exists with 16 components and `src/test/render.ts`.
- `TASKS_ID` and `TASKS_STOP` are defined in `update/src/names.ts` (not in `core`). `core/src/tasks.ts` does not exist. Task 1 creates it and `update` re-exports.
- `serveHub` refuses `tasks/result`, `tasks/progress`, `tasks/interrupt` by default (`TASK_RUNNER_INPUTS`); its option `refusedInputs` adds more. The plan text still holds.
- #1264 is not on main: `TaskEntry` has no `path`, `pending`, `cycle`. The conditional tests do not run.
- #1284: strict temp mode. Each test removes its temporary folders (no rule in tasks.md).
- Moved lines: README of `workbench-app` 196 to 206; `concepts.md` 503 to 521; `guide-check.test.ts` 243 to 254; the stage text also in `docs/architecture/README.md:212`.
- Port 4208 is free; 4206 and 4207 are in use (`--secrets`, `--project-views`). #1275 is archived. The delta of "The toolkit package" equals main plus `TaskStatus`.
- `read-pack.mjs` cannot place the Read: parts Context, Interfaces, Data Model, Examples, Failure Modes (exit 1). Children use `read-many.mjs` for them.

## Tasks

- T1: implementer done (report .superpowers/1-implementer.txt); NOT reviewed. STOP (plan fault): D6 `tasks/restore` needs the script name of the type for a new entry; `createTasks({ inputs, store })` has no source for it, and the part `update` holds no script list. Implemented `script: ""`, no test for a type with a script. The lead decides. Node 26 run of real-process tests is unconfirmed (shell printed v24).

- Ruling R-D6: a restored entry has `script` empty; a later mark sets it from its event. D6 and the spec say so. Test added; Node 26 runs of update and construct-manager pass (version printed). Plan facts corrected in tasks.md (commit 3d44e178).

- T1: review done (0 C, 0 I, 2 M; triage.md). Text-only fix of M2 needs no re-review (README of update). T1 done.

## Sublead apply2

- STOP before T2: the merge of `origin/main` (d7e2d382) has conflicts that are not trivial. #1264 is on main (b01fd460, #1347). The merge is aborted. No task is applied.
- Conflicts (hunks): `update/src/tasks.ts` (4), `update.ts` (4), `part.ts` (2), `task-runner.ts` (1), `tasks.result.test.ts` (1), `update.test.ts` (1), `update/README.md` (2), `construct-manager/src/script-host/proxy.ts` (1), `proxy.test.ts` (1), `host-tasks.test.ts` (2).
- The resolution is an integration of T1 with #1264, with a review: D5 steps 1 and 2 (`made` before a promotion, `made` under a held fault), the D6 fields `path`, `pending`, `cycle`, the fields `made` and `outOfDate` in the target entry of a refused write, and the conditional tests of 1.1 (T1-M1).

## Integration of main (#1264)

- Merge commit b1122d81: `origin/main` (d7e2d382) into 5179adfe. The review of the integration is open. T2 does not start before it passes.
- Ruling: R1: the integration is a separate step with its own review, and it is not a task of tasks.md.
- Ruling: R2: a restored entry has `path: [<component ID>]`, `pending: []`, and `cycle: null`; a restore of an existing entry sets only `made`.
- Ruling: R3: the target entry of a refused write has `made: null` and `outOfDate: false`; each existing entry keeps `made` at a cycle.
- Ruling: R4: the code is the union with the order of D5, and the MODIFIED requirement of `wishem/update/tasks` starts from the text of main.
- T1-M1 | fixed by the integration (R4 A7).
- The return of `taskResult` for a payload with no `result` is also a success (a result with no `changed`), so it keeps its `made`.
- Tests of this change also got `cycle: null` (`tasks.made.test.ts`, `proxy.test.ts`).
- The break `outOfDate: true` of the target entry survives: step 3 of D5 sets `false` again. The break of `made` of that entry fails its test.
- `openspec validate --strict` fails on one warning (requirement text of more than 500 characters). The run without `--strict` passes.
- Node.js 24: not run: not installed.
- T2: implementer done (report .superpowers/2-implementer.txt, copy in reports/951/apply2/); NOT reviewed. STOP (two plan faults); the lead decides. Next: review of T2 (diff from 18532b99), then T3.
- Plan fault 1: tasks.md 2.3 says that a client with the ID `task-storage` gets `not-permitted` from the running workbench. The storage holds that ID, so the hello gets `id-in-use` (D7; spec "The storage after its close"). The guide test asserts `id-in-use`, and `not-permitted` for a second client.
- Plan fault 2: the test guide and 2.3 use a field `prompt` of `Generator`, and the fixture `tasks/` has no such field. `tasks-status/` has the added field, which `generate` sends as `description`.
- T2 deviations, open for the review: `onWrite` can return a promise; the timeout of the guide test is 240 s (plan: 180 s).
- `workbench-app` full test: 2119 tests pass, exit 1 by temporary folders (#1374). Node.js 24: not run: not installed.

## Sublead apply3

- Merge ae525d5f: `origin/main` (316d75c3, #1387). No conflict; `workbench-app/scripts/start.ts` merged by git.
- Ruling: R1 (T2): in the running workbench a hello with `task-storage` gets `id-in-use`; tasks.md 2.3 and the design say so. No code change.
- Ruling: R2 (T2): the fixture `tasks-status/` has the field `prompt` that `generate` sends; the design says so.
- Ruling: R3 (T2): `onWrite` can return a promise, and the limits of the guide test are 220 s (timeout 240 s).
- T2: review (0 C, 1 I, 8 M), fix 77de7752, re-review (2 new M), fix a3faeb71, re-review (0). T2 done (triage.md).
- T2-M8: the guide test has 10 inputs and a limit of 5 s for the fake service; the sum is 235 s (timeout 240 s). tasks.md 2.3 says so (R3 gave 8 inputs and 220 s).
- STOP after T2 (design choice, T2-M5): a read error of `.wishem/tasks.json` other than "no file" gives the "is not valid" line, and the next change replaces the file. D7 names no such case. The lead decides.
- Next: T3. `origin/main` has a0d975d2 (#1394), not merged.

## Sublead apply4

- Ruling: T2-M5: a read error of `.wishem/tasks.json` other than ENOENT keeps the file: one line, no input, no write. Item 2.5 of Task 2 (spec, design, tasks).
- T2: item 2.5 done (3905d022), re-review (T2-M11, text fix). T2 done.
- Merge of origin/main (a0d975d2, #1394): no conflict; no MODIFIED requirement of this change is touched. #1394 adds the style guide group long-lists (check at T5).
- T3: implemented (bc839d61, 40040c0a, 619e3a28), review (0 C, 0 I, 2 M), text fix 024cbb7b. T3 done, except the two baselines.
- STOP after T3 (changed baseline): `components-run-light` and `components-run-dark` fail, because the style guide draws the longer stage message of D8. Not updated. Diffs: reports/951/apply4/components-run-{light,dark}-diff.png. The lead decides.
- Open for T5 (T3 fixer): `docs/architecture/README.md` lines 175, 217, 225 name only the part `store`, not `tasks`; lines 200 and 217 omit `task`, `taskOf`, `stopTask` of the prop `wishem`.
- Next: T4.

## Sublead apply5

- Merge of origin/main (cfb391ef, #1400, CI time limit only): no conflict.
- Ruling: R1 (baselines): update `components-run-{light,dark}.png` in this change with a Task 3 fixer; the style guide sample and the D8 message stay. tasks.md Task 3 says so. Task 5.2 does not change `components-run-*` again.
- T3: the two baselines are taken (afac4586, 4 passed). T3 done.
- T4: implemented (0d3691ee), review (0 C, 0 I, 3 M), fix cb4c4997, re-review (T4-M4, text fix). T4 done. The test of the guide scenario is in `agent/src/guide-topics.test.ts` (not in the Files line).
- Merge of origin/main (b3266374, #1395): no conflict. It rewrites the start and cleanup of `scripts/e2e-server.ts` (T5 follows the new form).
- T5: implemented (bd076d4b, c8a0bd90, 043de526, 7628e826, edc2698b). Report .superpowers/5-implementer.txt. Two plan faults in the test guide (P1: the service URL has no path; P2: step 10 cannot be done as written). Review next.
- T5: review (0 C, 3 I, 8 M), fix e3354997, re-review (0). T5 done. Tasks 1 to 5 are done.
- Open for the lead: P1 and P2 (test guide steps 4 and 10), T5-M2 to T5-M5, T5-M8; choices that the spec does not state: a new status or press removes the refusal text (C2), `display: contents` on the live region (C5).

## Gate

- Rulings R1 to R5, R7, and R8 of the review of Task 5 are applied (text only).
- Ruling: R6 (T5-M8): deferred to #1475 (the package view clips the sixth card of layer 3).
