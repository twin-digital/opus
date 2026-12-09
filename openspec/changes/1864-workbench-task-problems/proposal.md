---
issue: https://github.com/twin-digital/opus/issues/1864
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The proof of #976 (PR #1863, step 7) set a reference of a repair step of the workbench that made a cycle. The task of the step failed with `The write through the reference "target" enters a cycle: <cycle>.` The panels and the terminal showed the cycle, but the tab `Problems` showed `No problems.` and `0 errors`. A person who looks at the tab `Problems` does not see that a step of the workbench failed.

The issue asks for a decision: must the tab `Problems` show a refused write? The decision of this change is yes. A refused write fails the task of the step, and a failed task is a present problem until the next run of that task. The tab `Problems` shows the present problems.

## What Changes

- The workbench page makes one row of the severity `error` and the source `task` for each task of the workbench (the part `tasks` of the page port) with the status `failed`. The message names the script and holds the error, so a refused write shows its cycle text.
- A task that a view stopped (`The task was stopped.`), an interrupted task, and an idle entry with a `cycle` give no row.
- The row leaves when the entry leaves the status `failed`, with no reload.
- The tab counts the row.
- The guide test of the cycle (`tasks.cycle.guide.spec.ts`) checks the row and the count. The documents name the new source.

The select step of the sprite pipeline cannot enter a cycle in the page, because its target list offers only the image component of an asset. That limit is correct: the select step writes an image into an asset. This change does not change it. A repair step can enter a cycle, and the guide test uses such a reference.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/problems-panel`: the panel also shows the failed tasks of the workbench.

## Impact

- `@thrashplay/wishem-workbench-app` (private): a new page source of rows, `useProblems`, the guide test, `README.md`.
- `@thrashplay/wishem-update` (private): the export `TASK_STOPPED`.
- `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md` and `render.mjs` (the Problems panel also reads the part `tasks`), `nodejs/wishem/docs/milestones/static-sprite-pipeline.md` (the fault of step 7).
- The open plans #1638, #1639, #1640, and #1641 also change `src/tools/problem-sources.ts` and `src/Page.tsx`. See design.md D4.
