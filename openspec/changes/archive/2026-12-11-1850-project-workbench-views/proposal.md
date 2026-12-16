---
issue: https://github.com/twin-digital/opus/issues/1850
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

`wishem workbench` gives the agent no views folder for the workbench. The start uses the views folder of the installed workbench (`src/views`), and that folder is only read. A wish for a panel thus makes no panel. The sample pipeline of the milestone Static sprite pipeline needs a package of the project and a panel, and no start gives both.

## What Changes

- A new project has the empty folder `workbench/views/react/`. This is the views folder of the workbench of the project.
- `wishem workbench` gives that folder to the workbench as the option `views`, with `writeViews: true`. The agent writes a workbench view (a panel) into the project. The page draws it with the built-in views of the installed workbench.
- `wishem workbench` makes `workbench/views/react/` when a project of an earlier version does not have it.
- The views folder of the installed workbench is not in a code storage of `wishem workbench`. A rewind thus writes nothing in the installed workbench. A rewind restores the views of the project.
- The designer guide, the README of `workbench-archive`, the architecture document, and the test guide of the milestone describe the folder. The test guide does not use the workaround `launch.mjs`, and the change removes that file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project`: a new project has `workbench/views/react/`; `wishem workbench` gives it to the workbench as a views folder that the agent can write; the rule that the installed workbench gets no write is kept, with a rewind of a project view.
- `wishem/workbench/code-state`: the only-read views folder of the installed workbench applies to a start with `writeViews: false`, not to `wishem workbench`.
- `wishem/workbench/start`: the requirement on the only-read views folder names `writeViews: false` and not `wishem workbench`.

## Impact

- `nodejs/wishem/workbench-archive` (private): `src/launcher/project-paths.ts`, `src/launcher/new-project.ts`, `src/launcher/workbench.ts`, their unit tests, `tests/project.guide.test.ts`, `README.md`.
- `nodejs/wishem/docs`: `designer-guide.md`, `architecture/README.md` (the paragraph of `wishem workbench`, the rows "Workbench process", "Views folders", and "Wishem command process"; `architecture/render.mjs` only if the card "Views folders" changes), `milestones/static-sprite-pipeline.md`, `milestones/static-sprite-pipeline/launch.mjs` (removed).
- No change in `workbench-app`: the start already supports a project views folder (`--views`).
