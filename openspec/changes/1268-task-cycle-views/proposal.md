---
issue: https://github.com/twin-digital/opus/issues/1268
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

#1264 refuses a write that enters a cycle of tasks and puts the cycle in the part `tasks`, but no view shows it. Step 9 of the milestone `[WSH] Tasks` (#948) asks that "the views of both components show the cycle". The milestone also has no test that does steps 1 to 9 together with real processes (ruling R15 of #949). Each step has a test of its own change, but a fault that needs two steps in a sequence is not found.

## What Changes

- `TaskStatus` of `@thrashplay/wishem-ui` shows a cycle. When `cycle` of the `TaskView` has a value, it shows the warning badge `Cycle` next to the other badges. When `error` is `null`, it also shows the line `A chain of tasks makes a cycle: <A> -> <B> -> <A>` in its live region. The failed task of the cycle already shows the error text of #1264, which holds the cycle, so it gets no second line. The style guide shows the new states.
- A view reads the part `tasks` of a component with `taskOf` of #951. This change adds no read.
- A new fixture `tasks-milestone` holds two workbench components with task handlers, `Generator` and `Trim`, and their React views. `Generator` declares the secret `fake-image`, calls the fake image service, and writes through the reference `target` into `Trim`. `Trim` runs a task on `changed` and can write through the reference `next` back into `Generator`.
- The e2e mode `--tasks` of #951 gets the option `--tasks-fixture <name>`. In the mode `--tasks`, the secret store is `<tasks root>/store/secrets.json`, so a restart with the same `--tasks-root` keeps the key.
- A link client `workbench-app/scripts/link-rewind.ts` rewinds the workbench to the state before the last task mark of a component, and then replays it to the state before the rewind. Step 6 uses it. The page gets no rewind control (ruling R3).
- One test with real processes does steps 1 to 9 at the data level through the link. Two Playwright specs do steps 1 to 5 and 6 to 9 in the browser.

## Capabilities

### New Capabilities

- `wishem/workbench/tasks-end-to-end-test`: the fixture of the milestone, the option `--tasks-fixture`, the secret store of the mode `--tasks`, the link client of the rewind, and the tests of steps 1 to 9 with real processes and in a browser.

### Modified Capabilities

- `wishem/design-system/component-catalog`: `TaskStatus` shows a cycle, and the style guide shows the cycle states. The requirements are ADDED; the requirements of #951 do not change.

## Impact

- `@thrashplay/wishem-ui`: `TaskStatus` (no change of its props).
- `@thrashplay/wishem-workbench-app`: the style guide group `tasks`, `scripts/e2e-server.ts`, `scripts/link-rewind.ts`, the fixture `tests/fixtures/tasks-milestone/`, `src/start.tasks-milestone.guide.test.ts`, two Playwright specs, and the README.
- `nodejs/wishem/docs/designer-guide.md`: the cycle in the section of the task status.
- No new package, process, port, or dependency between packages. The architecture document does not change.
- The change applies after #951 (`TaskStatus`, `taskOf`, the mode `--tasks`, `tests/tasks-support.ts`) and #1272 (`context.secrets` and the secret guard) merge.
