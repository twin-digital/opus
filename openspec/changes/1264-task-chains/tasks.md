# Tasks

This change merges after #949. Start Task 2 only when #949 is on `main`; rebase onto `main` first. Task 1 does not need #949.

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, and the sum is less than the test timeout; each test with real processes kills each process that it started, also on a failure. A test of a rewind uses a history in which each restored value differs from the current value. A test written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. No test uses a fixed port.

## Task 1: The warning for a cycle of component references

Read: design D5, Interfaces (`@thrashplay/wishem-core`), "Other work and open bugs" (#1227); spec `wishem/core/model` (each requirement of the delta).
Files: `nodejs/wishem/core/src/validate-model.ts`, `src/component-cycles.ts` (the graph, the iterative Tarjan, the shortest cycle, `describeComponentCycle`), `src/component-cycles.test.ts`, `src/validate-model.test.ts`, `src/index.ts`, `nodejs/wishem/core/README.md`
Interfaces: produces `describeComponentCycle` (used by Task 3).

- [ ] 1.1 Write failing tests: each scenario of the spec with the exact warning text and path; a component of an asset in a cycle; a group of three with a shortcut gives the shortest cycle from the first component in the model order; a reference to a component that does not exist and a reference to a model of `targets` make no edge; `describeComponentCycle` for 2, 6, and 7 IDs and the ring of 20000. Verify they fail.
- [ ] 1.2 Implement the cycle check with an explicit stack (no recursion), and call it in `validateModel` after the reference warnings. Verify the tests pass and the other tests of `core` pass.
- [ ] 1.3 Add the test of a large model of D5: a ring of 20000 components (one warning, no `RangeError`, `validateModel` below 2000 ms) and a chain of 20000 with no cycle (no cycle warning). Give the measured times with and without the `next` values in the report. Verify it passes.
- [ ] 1.4 Document the warning and `describeComponentCycle` in `core/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-core` passes.

## Task 2: The path and changed from a task result

Read: design Context, D1, D2, Interfaces (`@thrashplay/wishem-update`), Data Model, Sequence; spec `wishem/update/update-subsystem` (the MODIFIED requirement); spec `wishem/update/tasks` (MODIFIED "A task result applies the returned writes with the usual checks", ADDED "A task result sends changed to its targets", "A mark holds its path", "The record holds the path of a task result", "A fault of a target keeps the writes of the task result").
Files: `nodejs/wishem/update/src/update.ts`, `src/part.ts`, `src/tasks.ts`, `src/task-result.ts`, `src/task-runner.ts`, `src/index.ts`, `src/tasks.chains.test.ts`, `src/tasks.chains.replay.test.ts`, `src/task-runner.test.ts`, `nodejs/wishem/update/README.md`, `nodejs/wishem/agent/guide/script-api.md`, `nodejs/wishem/docs/concepts.md` (the sentence on `changed` and `through`)
Interfaces: consumes `TaskMark`, `TaskEntry`, `createTasks`, `TaskResultPayload`, the result conversion, and `attachTaskRunner` of #949; produces `TaskMark.path`, `TaskEntry.path`, `TaskResultPayload.path`.

- [ ] 2.1 Write failing tests with a hub of `[time, bytes, ...createUpdate, createTasks]` and scripted `tasks/result` inputs: each scenario of the requirements in Read; a target in a different store gets no event; a disabled target and a component of an asset get no event; the names of `changed` follow the order of the map of the target for two writes in one result; a result with no `path` uses the path of the entry; a result with a different `path` is refused with `The path of the task result of the component <ID> is not the path of its task.` Verify they fail.
- [ ] 2.2 Implement the path in the marks and the entries (`[component]` for each mark that is not from a task result), D2 in the input `tasks/result`, and the check of the payload path. Verify the tests pass and each existing test of `update` passes.
- [ ] 2.3 Write a test of the runner: the payload of `tasks/result` holds the path of the entry, also for a chain of three with an in-process executor (paths `[A]`, `[A, B]`, `[A, B, C]`). Verify it fails, implement it in `task-runner.ts`, and verify it passes.
- [ ] 2.4 Write the replay test: a new hub from the record of the chain of three gives equal fields and an equal part `tasks`, and the executor runs zero times; a rewind to the result of `A` (after the mark of `B`, before its result) restores `seen` of `B` to a value that differs from the current value, and the executor runs no second time. Verify it passes, and break the path of D1 once to show a failing run.
- [ ] 2.5 Change the sentence "A write through a reference sends no `changed` to its target." in `update/README.md`, `agent/guide/script-api.md`, and `docs/concepts.md`: a write through a reference in a task result sends `changed`; the path. If the proxy of `construct-manager` needs a change for the new fields, make it with a test and report it. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-update --filter @thrashplay/wishem-agent` passes.

## Task 3: The refusal of a cycle and two paths

Read: design D3, D4, Interfaces (`@thrashplay/wishem-update`: `TaskEntry`, `taskResult`, `TaskCycleError`), Data Model, Examples, Failure Modes; spec `wishem/update/tasks` (MODIFIED "One task runs for each component at a time", ADDED "A write into a component on the path fails the task result", "The target of a refused write shows the cycle", "Two paths to one component run two times", "A stop and an interrupt drop the pending marks", "A replay gives the same refusal of a cycle").
Files: `nodejs/wishem/update/src/task-result.ts`, `src/update.ts`, `src/part.ts`, `src/tasks.ts`, `src/index.ts`, `src/tasks.cycle.test.ts`, `src/tasks.pending.test.ts`, `src/tasks.cycle.replay.test.ts`, `nodejs/wishem/update/README.md`
Interfaces: consumes `describeComponentCycle` (Task 1) and the path (Task 2); produces `TaskCycleError`, `TaskEntry.pending`, `TaskEntry.cycle`, `taskResult.cycle`.

- [ ] 3.1 Write failing tests: each scenario of the requirements in Read, with the exact error text; the entry of a target with no entry has each field of D3; a write with the same value into a component on the path is not refused; the next mark sets `cycle` to `null`; a diamond with an in-process executor that each test holds and releases runs `D` two times with the two paths; the order of D4 in one input (a result that ends `C` with a pending mark, and a new mark for `C` in the same input); `tasks/interrupt` and `tasks/stop` drop `pending`, and the runner starts no task after them. Verify they fail.
- [ ] 3.2 Implement the cycle check in the result conversion, `taskResult.cycle`, the entries of D3, and the pending marks of D4. Verify the tests pass and each test of `update` passes.
- [ ] 3.3 Write the rewind and replay tests: a new hub from the record of the cycle of two and of the diamond gives an equal part `tasks` and equal fields, and the executor runs zero times; a rewind to the result of `A` (after the mark of `B`, before its refused result) restores `cycle` of `A` to `null` from `[A, B, A]`, and the runner sends `tasks/interrupt` for `B`; a rewind while `D` works with a pending mark drops the mark and starts no task. Verify they pass, and break the check of the path once to show a failing run.
- [ ] 3.4 Document the cycle, the pending marks, and the entry fields in `update/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-update` passes.

## Task 4: The real-process test of steps 8 and 9, and the documents

Read: design D2, D3, Examples, The test guide, Package Impact, Other work and open bugs; spec `wishem/update/tasks` ("A write into a component on the path fails the task result", "The target of a refused write shows the cycle"); spec `wishem/core/model` ("A cycle of component references is a warning").
Files: `nodejs/wishem/workbench-app/tests/fixtures/chains/` (model, scripts, the view), `nodejs/wishem/workbench-app/src/start.chains.guide.test.ts`, `nodejs/wishem/docs/concepts.md` (the section "Tasks": chains, the path, the cycle, the pending mark), `nodejs/wishem/docs/glossary.md` (the term "path of a task"), `.changeset/`
Interfaces: consumes each earlier task, the fixture pattern and the helpers of `start.tasks.guide.test.ts` (#949), and the in-process fake service (#956).

- [ ] 4.1 Write the fixture and the test `start.chains.guide.test.ts`: steps 1 to 6 of the test guide with real processes and the limits of the test guide. Break the cycle check of Task 3 on purpose in the working tree, show the failing run, and then restore the code. Verify it passes on Node.js 24 (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.chains.guide.test.ts`) and on Node.js 26 (`PATH=$HOME/.nvm/versions/node/v26.13.1/bin:$PATH` with the same command).
- [ ] 4.2 Do the steps of the test guide by hand on Node.js 26, and write the real result of each step in the report.
- [ ] 4.3 Write the chains in the section "Tasks" of `docs/concepts.md` and the term in `docs/glossary.md`. Verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes (no package, process, or relationship changes).
- [ ] 4.4 Add the changesets of the Package Impact table, one for each distinct change (`core`, `update`, `agent`). Verify `pnpm exec changeset status` lists each of them, and `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-update --filter ...@thrashplay/wishem-core` passes.

## Workflow follow-up

- Archive the change after the final review and after the archive of #949 (the delta of `wishem/update/tasks` needs its main spec). Finish with `superpowers:finishing-a-development-branch`.
