---
issue: https://github.com/twin-digital/opus/issues/949
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

A script cannot do work outside the construct. A handler is synchronous and pure, so it cannot call a service on the network or store new bytes. The milestone `[WSH] Tasks` (#948) adds the **task**: a handler that runs in the background and whose result is a recorded input. This change builds the task handler, the status of a task, and the task runner. The secrets (#950), the tools of a view and "out of date" (#951), and the guide (#952) build on it.

## What Changes

- `task(handler, options?)` of `@thrashplay/wishem-scripts` marks a handler of each kind of event as a task. A task handler is `async`. A script imports `task` as a value. A task on `time/advance` gives a warning line when the scripts load.
- When the update subsystem applies an event whose handler is a task, it runs no code. It marks the task `working` in the new part `tasks` of the joined state, with a copy of the props. One task runs for each component at a time.
- The **task runner** is an I/O subsystem. Its output half reads the part `tasks` and starts each new task with the context: the reads of a pure handler, `bytes` (`put`, `get`), `signal`, and `progress`. Its input half sends the **task result**: the input `tasks/result`.
- The update subsystem applies the writes of a task result with the usual checks of a write. A write problem makes the status `failed`. It never holds the construct.
- The part `tasks` holds, for each component, the status (`idle`, `working`, `failed`, `interrupted`), the event, the error, and the progress message. Only inputs change it.
- A stop (`tasks/stop`), the time limit, and an error each end the task with the error and no writes.
- Decision of question 1 of #948: the default time limit is 120 seconds. `task(handler, { timeLimit })` sets 1 to 3600 seconds.
- Decision of question 3 of #948: each progress message that the runner sends is an input `tasks/progress` in the record. The runner sends at most one for each task in each second. The last message wins.
- A rewind and a replay never run a task again. After a rewind and at the attach of the runner, a `working` task that no runner runs becomes `interrupted`.
- `bytes.put` stores the bytes and adds the entry to the byte index before the task result can refer to the hash.
- A task runs in the workbench construct (in the workbench script process), in a product construct process of the workbench, and in the construct process of a product build.
- **BREAKING (private packages only)**: the workbench script process gets `--allow-net` on Node.js 25 or later, so a workbench task can use the network.
- The architecture document shows the services on the network that a task calls.

## Capabilities

### New Capabilities

- `wishem/update/tasks`: the task marks, the part `tasks`, the inputs of a task, the task result, and the task runner.

### Modified Capabilities

- `wishem/scripts/script-contract`: `task()`, the task handler, its context, the warning, and the value import of `task`.
- `wishem/workbench/workbench-scripts`: the workbench script process runs tasks and has the network.
- `wishem/workbench/construct-manager`: `scriptProcessOptions` adds `--allow-net` for the workbench script process, and a product construct process runs tasks.
- `wishem/distribution/product-build`: the bundle resolves the import of `task`, and a product build runs tasks.
- `wishem/architecture/diagrams`: the diagrams show the services on the network of a task.

## Impact

- `scripts`, `update`, `construct-manager`, `product-build`, `workbench-app`, and `docs-check` (the architecture document). The secrets, the tools of a view, out of date, and the guide topic are not in this change.
- The tests use the local HTTP service `@thrashplay/wishem-fake-image-service` of #956. #956 merges before Task 4 of this change starts.
- No new package and no new dependency between packages, except development dependencies on the fake image service.
