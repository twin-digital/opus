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
- A rewind and a replay never run a task again. After a rewind, and at a start from a record, a `working` task that no runner runs becomes `interrupted`. The runner attaches before `update/start`, so a task on `start` runs at each start.
- `bytes.put` stores the bytes and adds the entry to the byte index before the task result can refer to the hash.
- A task runs in the workbench construct, in a product construct of the workbench, and in a product build. In each place, the task code runs in a **task process**: a child process with the permission model and `--allow-net` on Node.js 25 or later, with no link and no connection to the hub. The workbench script process keeps no network (#885).
- The architecture document shows the task processes and the services on the network that a task calls.

## Capabilities

### New Capabilities

- `wishem/update/tasks`: the task marks, the part `tasks`, the inputs of a task, the task result, and the task runner.

### Modified Capabilities

- `wishem/scripts/script-contract`: `task()`, the task handler, its context, the warning, and the value import of `task`.
- `wishem/update/update-subsystem`: the input type `tasks/result`, the fields `marks` and `taskResult` of the part `update`, the mark of a task for `update/send`, and the refusal of a second `update/send`.
- `wishem/workbench/workbench-scripts`: the script host runs workbench tasks in its task process.
- `wishem/workbench/construct-manager`: the task process, `--allow-net` for a process with the option `net`, and the tasks of a product construct.
- `wishem/distribution/product-build`: the bundle resolves the import of `task`.
- `wishem/distribution/product-process`: a product build runs its tasks in `construct.mjs --tasks`, and serves the bytes of a task from memory.
- `wishem/architecture/diagrams`: the diagrams show the task processes and the services on the network of a task.

## Impact

- `scripts`, `update`, `construct-manager`, `product-build`, `workbench-app`, and `docs-check` (the architecture document). The secrets, the tools of a view, out of date, and the guide topic are not in this change.
- The tests use the local HTTP service `@thrashplay/wishem-fake-image-service` of #956. #956 merges before Task 4 of this change starts.
- #1264 adds `changed` from a task result, the path, and the cycle.
- No new package and no new dependency between packages, except development dependencies on the fake image service.
