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
