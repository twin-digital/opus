---
issue: https://github.com/twin-digital/opus/issues/1633
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

A pure handler clears a field with the value `undefined`. A task cannot do this: `runTask` refuses a result with `undefined`, because the result goes through JSON to the hub, and JSON does not keep `undefined`. So the select step `Latest` of the topic `generators` (#1615) keeps a stale `prompt` in the product image when its item has no prompt to push.

## What Changes

- A task result clears an own prop or a field of a target with the value `undefined`, as the result of a pure handler does.
- The task process sends the clear as the value `null` in the payload `tasks/result`. The update subsystem reads `null` at these two places as a clear. A `null` that the script returns at these places is an error of the task, as it is for a pure handler.
- The select step `Latest` of the topic `generators` pushes `undefined` for each shared field that the candidate of its item does not give. The product image then holds no stale `prompt`.
- The topic `tasks` says that a value `undefined` in a task result clears the field.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/tasks`: a task result clears a field with `undefined`; the clear value of the payload `tasks/result`; a `null` of the script is refused.
- `wishem/agent/guide`: the select step `Latest` clears each shared field that the candidate does not give; the topic `tasks` gives the clear.

## Impact

- `nodejs/wishem/update`: `runTask` and `writeResult` (`run-task.ts`, `task-result.ts`, `update.ts`), README.
- `nodejs/wishem/agent`: `guide/generators.md`, `guide/tasks.md`, the guide tests.
- `nodejs/wishem/workbench-app`: `src/start.generators.guide.test.ts` and its README paragraph.
- No new package, no new dependency, no change of a container or of a store schema.
