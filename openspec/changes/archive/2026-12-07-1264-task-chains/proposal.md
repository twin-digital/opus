---
issue: https://github.com/twin-digital/opus/issues/1264
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

The milestone `[WSH] Tasks` (#948) needs chains of tasks: the result of one task goes through a reference into a second component, and the second component runs its own task. The owner agreed the rules in #948, section "`changed` from a task result". The task runner of #949 sends no `changed` from a task result, so a chain cannot start, and nothing stops a chain that comes back to a component.

## What Changes

- A write through a reference in a task result sends `changed` to its target, with the names of the changed props. The component of the task gets no `changed` from its own task result. A write through a reference in a pure handler still sends no `changed`.
- Each task mark, each entry of the part `tasks`, and each task result hold the **path**: the list of the components that the chain went through, from the first input to this task. The record holds the path in the payload of `tasks/result`.
- A write through a reference whose target is on the path fails the whole task result with no write. The entry of the task component and the entry of the target each show the cycle in the part `tasks`. A target with no entry gets one. A replay gives the same refusal.
- The rule uses the path, not each component that the chain reached. Two paths can reach one component, and that component runs one time for each path. A `changed` from a task result for a component whose task is working waits as a pending mark, and starts when the working task ends. A chain has no depth limit.
- The validation of a model gives one warning for each group of components that make a cycle of `component` references. It is not an error. The check is linear in the number of components and references.
- A real-process test in `workbench-app` does steps 8 and 9 of the test guide of #948 at the data level, on Node.js 24 and 26.
- The views of a cycle and the end-to-end run of steps 1 to 9 of #948 are in #1268, not in this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/tasks`: `changed` from a task result, the path, the pending mark, and the refusal of a cycle. This capability is added by #949, and this change merges after #949.
- `wishem/update/update-subsystem`: the event `changed` comes for a write through a reference in a task result.
- `wishem/core/model`: the warning for a cycle of `component` references.

## Impact

- `core` (the cycle warning and `describeComponentCycle`), `update` (the task result, the marks, the part `tasks`, the runner), `agent` (the guide text about `changed`), and the tests and fixtures of `workbench-app`.
- No new package, no new process, and no new dependency between packages. The architecture document does not change.
- #949 merges first. #1268 shows the cycle in the views and runs the milestone test guide.
