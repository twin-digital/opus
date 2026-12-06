---
issue: https://github.com/twin-digital/opus/issues/951
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

The task runner of #949 keeps the status of each task in the part `tasks` of the joined state, but no view can read it or stop a task. A designer cannot see that a task works, failed, or stopped. A designer also cannot see that a result is old: a change of a prop that a result was made from leaves the old result with no mark. The milestone `[WSH] Tasks` (#948) needs both for steps 2 to 5 of its test guide.

## What Changes

- A view reads the status of its own task with `wishem.task`, and stops the task with `wishem.stopTask()`. A view reads the status of a different component with `wishem.taskOf(componentId)`, a shared read next to `assetComponent`. The React renderer and the PixiJS renderer give the same three members.
- `taskView(tasks, component)` of `core` gives the view of an entry: `status`, `event`, `error`, `progress`, `outOfDate`, and `cycle`. A component with no entry is idle.
- The stage of the workbench accepts `tasks/stop` as well as `update/send`, so the views of the product can stop a task. The refusal message of the stage changes.
- **Out of date.** A successful task result records the hash of the props that it was made from (`made`). When one of these props changes, the entry is `outOfDate` until the next successful result. A failed run keeps the mark.
- The task storage of the workbench keeps one fact for each component, the `made` of its last successful result, in `.wishem/tasks.json` of the workbench model folder. It reads the file at the start and sends the input `tasks/restore`. "Working" and "failed" are not saved. #949 makes a `working` status of a record `interrupted` at the start; this change shows that status in a view.
- The new W1 component `TaskStatus` shows the status in a workbench view: Idle, Working with a spinner, the progress, and `Stop`, Failed with the error text, Interrupted, and the badge "Out of date". The style guide shows it and a view of a task in each state.
- An e2e mode `--tasks` (port 4208) and a Playwright test do the test guide in a browser.

## Capabilities

### New Capabilities

- `wishem/workbench/task-storage`: the file `.wishem/tasks.json`, its write, and its restore at the start.

### Modified Capabilities

- `wishem/update/tasks`: the record of `made`, `outOfDate`, and the input `tasks/restore`.
- `wishem/renderer-html/views`: `wishem.task`, `wishem.stopTask()`, `wishem.taskOf()`, and the stub.
- `wishem/renderer-html/renderer`: the views follow the part `tasks`.
- `wishem/renderer-pixi/renderer`: the same members in the tools of a PixiJS view, and the optional input port.
- `wishem/workbench/stage`: the stage accepts `tasks/stop`, and the new refusal message.
- `wishem/design-system/component-catalog`: `TaskStatus` and the style guide group `tasks`.
- `wishem/agent/guide`: the topics `view-api` and `renderers` give the task members.
- `wishem/architecture/diagrams`: the entity diagram of the model folder and the component diagram of the workbench process show the task storage.

## Impact

- Packages: `core`, `update`, `construct-manager`, `renderer-react`, `renderer-pixi`, `workbench-app`, `agent` (guide text), and `docs-check`. No new package and no new dependency between packages.
- The change builds on the plan of #949 and merges after it. #1264 adds `path`, `pending`, and `cycle` to the entries; `taskView` reads `cycle` with the default `null`, so either order works.
- **#1273 (Task status in Godot views)** holds the Godot part, while Godot work is paused. It needs: the fourth argument `tools` of `update` when a Godot view declares four parameters (`get_method_argument_count`); `tools.task` (a Dictionary with the keys of `TaskView`), `tools.stop_task()`, and `tools.task_of(id)`; an optional input port of the Godot renderer; and one input subsystem of the Godot application. The names are in design.md, D4.
- #1268 uses `wishem.task`, `wishem.stopTask()`, `wishem.taskOf()`, `outOfDate`, and `cycle` for steps 2 to 5 and 9 of the milestone.
