---
issue: https://github.com/twin-digital/opus/issues/1859
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

The review of #1774 found that the `close` event of a construct process did not come after a `disconnect()` and a `SIGKILL` of the process. The cause is in Node.js. Node.js counts the IPC channel as one of the parts that `close` waits for. When the parent calls `child.disconnect()`, Node.js closes the channel but does not count it. Thus `close` never comes, also after the process ends. A probe on Node.js 26.13.1 shows this: the `exit` event comes at 304 ms, and no `close` comes in 90 s.

No production code of Wishem calls `disconnect()` on a child. But the construct manager waits for `close` at a stop, at a kill, and at a restart. A test hook (`holdRestart`) gives the child process to a test, and the test can disconnect it. Then `close()` of the construct waits for all time.

## What Changes

- The construct manager finds the end of a construct process from the `exit` event and the end of its `stdout` and `stderr`. It does not wait for the `close` event of Node.js.
- After a disconnect of the IPC channel from the side of the construct manager, a stop, a kill, a restart, and a check of the product scripts end as they do with no disconnect.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/construct-manager`: a new requirement: the construct manager finds the end of a product construct process also after a disconnect of its IPC channel from the side of the construct manager.

## Impact

- `nodejs/wishem/construct-manager`: a new internal module `src/child-ended.ts` and its tests; `src/launchers.ts` (`forkConstruct` and `checkProductScripts`); `src/launchers.restart.test.ts`.
- No new package, no new dependency, no change of a container or of a store schema, no change of a public API.
