# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test with real processes kills each process it started, also on a failure. A test of a stop or of an event during a run holds the work at a known point (an option of the test or `hold()` of the fake service), never with a delay or a poll. A test of a rewind uses a history in which each restored value differs from the current value. A test written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. Tests that need an HTTP service use `@thrashplay/wishem-fake-image-service` (#956) on port 0. No test uses the ports 4199 to 4203, 4300 to 4399, or 4771 to 4773.

## Task 1: task() and the task types in the scripts package

Read: design D1, D2, Interfaces (`@thrashplay/wishem-scripts`); spec `wishem/scripts/script-contract` (each requirement of the delta).
Files: `nodejs/wishem/scripts/src/task.ts`, `src/task.test.ts`, `src/task.types.test.ts`, `src/types.ts`, `src/index.ts`, `src/node.ts` (the resolve hook next to `version-hook.ts`), `src/scripts-import-hook.test.ts`, `src/script-types.ts` (only if `Handlers` needs it), `nodejs/wishem/scripts/README.md`
Interfaces: produces `task`, `isTask`, `taskOptions`, `taskNames`, `taskWarnings`, `TASK_MARK`, `TaskOptions`, `TaskBytes`, `TaskContext`, `TaskHandler`, `Task`.

- [ ] 1.1 Write failing tests: `task` gives a function that `isTask` finds and `taskOptions` gives `{ timeLimit: 120 }`; `{ timeLimit: 0 }`, `3601`, and `1.5` throw the `TypeError` of the spec; a mark made with `Symbol.for('wishem.task')` by a second copy is found; `checkScripts` accepts a task for an event name and for a custom name; `taskNames` and `taskWarnings` give the values of the spec. Verify they fail.
- [ ] 1.2 Implement `task.ts` and the types (`Script` accepts `Handler | Task` for each key; `TaskSignal` resolves to the global `AbortSignal` when a lib declares it). Write `task.types.test.ts` with `expectTypeOf`: a task in `satisfies Handlers<'generate'>`, a wrong prop is an error, and `signal` passes to `fetch`. Verify the tests pass and `no-node-types.test.ts` passes.
- [ ] 1.3 Add the resolve hook: a script file of a loaded folder that imports `@thrashplay/wishem-scripts` gets the root entry of the loader. Test it with a fixture folder outside the workspace (a temporary folder with no `node_modules`) under the permission model, as `load-version.permission.test.ts` does. Verify it fails before the hook and passes after it.
- [ ] 1.4 Document the exports and the hook in `scripts/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-scripts` passes.

## Task 2: The marks, the part tasks, and the inputs of a task

Read: design D3, D4, D5, Interfaces (`@thrashplay/wishem-update`, the part types), Data Model; spec `wishem/update/tasks` (requirements "The update subsystem marks a task and does not run it" to "An error, a stop, and the time limit end a task with no writes", and "A task that no runner runs becomes interrupted" for the input only).
Files: `nodejs/wishem/update/src/update.ts`, `src/part.ts`, `src/names.ts`, `src/send.ts`, `src/tasks.ts` (the model subsystem `tasks`), `src/task-result.ts` (the result to writes, shared with `runHandlers`), `src/index.ts`, `src/tasks.test.ts`, `src/tasks.result.test.ts`, `src/tasks.replay.test.ts`, `nodejs/wishem/update/README.md`, `nodejs/wishem/construct-manager/src/script-host/proxy.ts` and `protocol.ts` (the part `tasks` in `HostState`, `marks: []` in the faulted part)
Interfaces: consumes `isTask`, `taskOptions` (Task 1); produces `TASKS_ID`, the four input names and payloads, `TaskMark`, `TaskEntry`, `TasksPart`, `createTasks`, `UpdatePart.marks`, `UpdatePart.taskResult`.

- [ ] 2.1 Write failing tests with a hub of `[time, bytes, ...createUpdate, createTasks]` and scripted inputs (no runner): each scenario of the requirements in Read, with the exact messages; a mark from `changed`, `start`, `update/send`, and `time/advance`; a stale mark with a different `seq` sets nothing; a result while a fault is held; a write through a reference into a target store; `tasks/progress`, `tasks/stop`, and `tasks/interrupt` for a component that is not working are refused. Verify they fail.
- [ ] 2.2 Implement the marks, `createTasks`, and the result conversion (refactor the result code of `runHandlers` into `task-result.ts`, with no change of a handler behavior). Verify the new tests and each existing test of `update` pass.
- [ ] 2.3 Add a replay test: a new hub from the record of 2.1 gives an equal part `tasks` and equal fields, and runs no handler. Verify it passes.
- [ ] 2.4 Add the part `tasks` to `HostState` and `marks: []` to the faulted part of the proxy, with a test in `proxy.test.ts`. Document the part, the inputs, and the order of the hub in `update/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-update` passes.

## Task 3: runTask and the task runner

Read: design D6, D7, D8, D9 (first paragraph), Interfaces (`TaskExecutor`, `attachTaskRunner`, `runTask`), Sequence, Failure Modes; spec `wishem/update/tasks` (requirements "The progress of a task is a recorded input" to the end).
Files: `nodejs/wishem/update/src/run-task.ts`, `src/task-runner.ts`, `src/run-task.test.ts`, `src/task-runner.test.ts`, `src/task-runner.rewind.test.ts`, `src/index.ts`, `nodejs/wishem/update/README.md`
Interfaces: consumes the inputs and the part of Task 2; produces `runTask`, `attachTaskRunner`, `TaskExecutor`, `TaskRequest`, `TaskOutcome`, `TaskServices`.

- [ ] 3.1 Write failing tests of `runTask`: the context keys of the spec (no `submit`, no `read`, no `random`), the reads of the state of the mark, `ref`, a thrown error gives its `errorText`, a result that is not JSON data gives the error of D6, and `bytes` calls the services. Verify they fail; implement; verify they pass.
- [ ] 3.2 Write failing tests of the runner with an in-process executor that each test holds and releases: a new mark starts one run; the result input follows; the time limit with a test timer (`{ timeLimit: 1 }`); a stop aborts the signal and a late outcome sends nothing; the progress throttle (first at once, then one in each `progressMs`, the last wins, cut at 200); the start and end lines. Verify they fail; implement; verify they pass.
- [ ] 3.3 Write the rewind tests: a rewind to before a running mark aborts it; a rewind between the mark and the result sends `tasks/interrupt`; the attach to a hub that replayed a record with a working entry sends `tasks/interrupt`; a replay runs the executor zero times. Use a history in which `image` changes from `H1` to `H2`. Verify they pass, and break the "not a rewind" check once to show a failing run.
- [ ] 3.4 Document `runTask` and the runner in `update/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-update` passes.

## Task 4: Workbench tasks in the workbench script process

Read: design D9 (Workbench), D10, Interfaces (`@thrashplay/wishem-construct-manager`), Security, Failure Modes; spec `wishem/workbench/workbench-scripts` (each requirement of the delta), spec `wishem/workbench/construct-manager` (the MODIFIED requirement).
Files: `nodejs/wishem/construct-manager/src/script-process.ts`, `src/script-host/protocol.ts`, `src/script-host/process.ts`, `src/script-host/host.ts`, `src/script-host/attach.ts`, `src/script-host/task-executor.ts`, `src/script-host/host-tasks.test.ts`, `src/script-host/host-permissions.test.ts`, `src/script-host/host-async.test.ts` (the socket scenario), `src/script-permissions.test.ts`, `src/script-host/fixtures/tasks/`, `nodejs/wishem/construct-manager/README.md`, `nodejs/wishem/construct-manager/package.json` (dev dependency on the fake service)
Interfaces: consumes `runTask`, `attachTaskRunner`, `createTasks` (Tasks 2 and 3); produces the option `net` of `scriptProcessOptions` and the option `taskBytes` of `attachScriptHost`.

- [ ] 4.1 Write failing tests: the flags of `scriptProcessOptions` with `net` (both versions of Node.js); a workbench task fetches from the fake service and returns a hash that a fake `taskBytes` put; a tick applies in its call limit while the service holds the answer; `tasks/stop` aborts the fetch in the script process; the end of the script process during a task gives `failed`. Verify they fail.
- [ ] 4.2 Implement the messages, the executor, the runner in `attachScriptHost`, and `net: true` in `startScriptHost`. Print the warnings of `taskWarnings` as `scripts:` lines at each load. Change the socket scenario of `host-async.test.ts` and `host-permissions.test.ts` to the MODIFIED spec. Verify the tests pass.
- [ ] 4.3 Document the task messages and the network in `construct-manager/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-construct-manager` passes.

## Task 5: Tasks in a product construct

Read: design D3 (the order of the hub), D9 (Product construct of the workbench), Interfaces (`ProductConstructOptions`, `ChildProcessLauncherOptions`); spec `wishem/workbench/construct-manager` (the ADDED requirement).
Files: `nodejs/wishem/construct-manager/src/product-construct.ts`, `src/product-construct-process.ts`, `src/process-bytes.ts`, `src/launchers.ts`, `src/product-construct.tasks.test.ts`, `src/launchers.tasks.test.ts`, `nodejs/wishem/construct-manager/README.md`
Interfaces: consumes `runTask`, `attachTaskRunner`, `createTasks`, `taskWarnings`; produces `putBytes` of `startProductConstruct` and `writeBytes` of `childProcessLauncher`.

- [ ] 5.1 Write failing tests: `createProductHub` has the part `tasks`; a product task with an in-memory `putBytes` adds the `bytes/add` input before the result; a launched product construct process sends the bytes over IPC and the launcher writes `.wishem/blobs/<hash>` of a temporary product folder, with no input to a workbench hub; a put over 32 MiB rejects; a step back to before the mark runs no task again. Verify they fail.
- [ ] 5.2 Implement the runner in `startProductConstruct` (after `update/start`), `putBytes`, the IPC message `bytes-put` with its answer and limit, and `writeBytes`. Verify the tests pass.
- [ ] 5.3 Document it in `construct-manager/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-construct-manager` passes.

## Task 6: Tasks in a product build

Read: design D2 (the product build), D9 (Product build); spec `wishem/distribution/product-build` (each requirement of the delta); design "Other work and open bugs" (#1254, #1259).
Files: `nodejs/wishem/product-build/src/build/product-sources.ts`, `src/build/product-sources.test.ts`, `src/run/product-process.ts`, `src/run/construct.ts`, `src/run/main.tasks.test.ts`, `src/run/fixtures/` (a product with a task), `nodejs/wishem/product-build/README.md`, `nodejs/wishem/product-build/package.json` (dev dependency on the fake service)
Interfaces: consumes `task`, `taskWarnings`, `putBytes` of `startProductConstruct` (Tasks 1 and 5).

- [ ] 6.1 Write failing tests: a product script that imports `task` builds, and a product package that imports `@thrashplay/wishem-scripts` stops the build; `node run.mjs` of a built fixture runs the task against the fake service, serves `/bytes/<hash>`, and writes no file in the build folder. The build test builds one time. Verify they fail.
- [ ] 6.2 Implement the plugin rule, the memory store of `putBytes`, the read of it in `readBytes`, and the warning lines. Verify the tests pass.
- [ ] 6.3 Document it in `product-build/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-product-build` passes.

## Task 7: The workbench start, the test guide, and the documents

Read: design D3 (the order of the hub), D9 (Workbench), C4 diagrams, The test guide, Other work and open bugs; spec `wishem/architecture/diagrams`, spec `wishem/workbench/workbench-scripts` (the ADDED requirements), spec `wishem/workbench/construct-manager` (the ADDED requirement).
Files: `nodejs/wishem/workbench-app/scripts/start.ts`, `src/start.tasks.guide.test.ts`, `tests/fixtures/tasks/`, `nodejs/wishem/workbench-app/README.md`, `nodejs/wishem/workbench-app/package.json` (dev dependency on the fake service), `nodejs/wishem/docs/architecture/render.mjs`, `README.md` and the SVG files of that folder, `nodejs/wishem/docs/concepts.md` (a section "Tasks" with the decisions of questions 1 and 3), `nodejs/wishem/docs/glossary.md` (task, task runner, task result), `nodejs/wishem/CLAUDE.md` (the package lines of `update` and `construct-manager`)
Interfaces: consumes each earlier task.

- [ ] 7.1 Write the failing test `start.tasks.guide.test.ts`: steps 1 to 9 of the test guide through the link with real processes and the in-process fake service, with the hold point of the stop. Verify it fails.
- [ ] 7.2 Wire `createTasks` and the `taskBytes` of `construct.bytes` (each store, read when the first task puts) in `start.ts`, and `writeBytes` of the launcher with `createByteStore` of the product folder. Verify the test passes and the other tests of `start.*` pass.
- [ ] 7.3 Do the steps of the test guide by hand, and write the real result of each step in the report.
- [ ] 7.4 Update the architecture document with the `diagrams` skill: "Network service" in the context and container diagrams, and the table rows of the three containers. Look at each changed SVG in each theme. Write the section "Tasks" in `concepts.md` and the terms in `glossary.md`. Verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes, and `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-workbench-app --filter @thrashplay/wishem-docs-check` passes.
- [ ] 7.5 Add the changesets of the Package Impact table, one for each distinct change. Verify `pnpm exec changeset status` lists each package of the table.

## Workflow follow-up

- Break-test `update` (the new part and the runner) and `scripts` before the final review.
- Archive the change after the final review, and finish with `superpowers:finishing-a-development-branch`.
