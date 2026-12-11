---
issue: https://github.com/twin-digital/opus/issues/1969
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

Node.js gives no `close` event for a child process after a parent-side `disconnect()` of its IPC channel, also after the child ends (the cause of #1859). Change #1859 added `childEnded` (`src/child-ended.ts` of `construct-manager`) and used it in `src/launchers.ts`. Two other places of `construct-manager` still wait for `close`:

- The parent of a task process (`src/task-process.ts`). When `close` does not come, each open task waits for all time, the next task goes to the process that ended, and `close()` of the task process does not end.
- The bridge worker of the script host (`src/script-host/worker.ts`). When `close` does not come, the bridge gets no `ended` message, and the worker does not close its port after the message `close`.

No production code of Wishem calls `disconnect()` on these children now. The change removes the exposure.

## What Changes

- The parent of a task process finds the end of the task process with `childEnded`, not with the `close` event.
- The bridge worker of the script host finds the end of the workbench script process with `childEnded`, not with the `close` event.
- After a parent-side disconnect of the IPC channel, an open task fails, the next task starts a new task process, the close of a task process ends, and the bridge reports the end, as they do with no disconnect.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/construct-manager`: a new requirement: the parent of a task process and the bridge worker of the script host find the end of their child process also after a parent-side disconnect of its IPC channel.

## Impact

- `nodejs/wishem/construct-manager`: `src/task-process.ts`, `src/script-host/worker.ts`, `src/script-host/worker.test.ts`, and a new test file `src/task-process.disconnect.test.ts`.
- No new package, no new dependency, no change of a container or of a store schema, no change of a public API. The architecture document does not change.
