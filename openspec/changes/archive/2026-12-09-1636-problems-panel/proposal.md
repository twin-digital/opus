---
issue: https://github.com/twin-digital/opus/issues/1636
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A person who saves a `state.json` or a definition file of the product with a fault sees nothing on the workbench page. Only the terminal names the problem, and the page keeps the old values (finding F6 of the review #1613). The owner asked on 2026-12-08 for a table of the errors, the warnings, and the other messages of the product, like the Problems panel of an IDE (marker issue #1634). This change makes the base of that panel. The changes #1637, #1638, #1639, #1640, #1641, and #1642 add to it.

## What Changes

- `core` gets the record of a problem of the product (`ProductProblem`): the severity (`error`, `warning`, `message`), the message, the source, the file, the line, the column, and the thing.
- The workbench hub gets the model subsystem `problems`. Its part holds the problems that are true now, in one list for each key. Only the problem list of the workbench process writes the part, through the input `problems/set`. The link refuses that input.
- The problem list (`attachProblemList`) is the interface of each source: `set(key, problems)` replaces the problems of one key. After each rewind, and at the start, the problem list writes its current lists again, so a rewind never gives old problems.
- The storage subsystem of the product model folder gives the problems of each read to the problem list, in addition to its terminal lines. A problem has the file (relative to the model folder), the line and the column in that file, and the thing (an entity, a component, a field, a component type, or an asset). When the model on the disk is not correct, one row of the severity `message` says that the last correct model stays, and that saves wait, when they do. The terminal lines do not change.
- `ui` gets the component `Table`. The component `Tabs` gets content after the label of a tab, and panels that stay mounted.
- The bottom dock of the workbench page gets a tab list: the tab `Wishes` (the wish box) and the tab `Problems`. The tab `Problems` always shows the count of the errors and of the warnings. Its panel shows the table of the problems in a fixed order, with a limit of rows.
- The style guide, the specifications, the READMEs, the architecture document, and the test guide of the milestone (`docs/milestones/manual-game-creation-r1.md`, which exists after #1635) give the panel and the model source.

## Capabilities

### New Capabilities

- `wishem/workbench/problem-list`: the part `problems`, the input `problems/set`, the problem list, its keys, its limits, and its behavior after a rewind.
- `wishem/workbench/problems-panel`: the tab `Problems` of the dock, the count, the table, the order, the limit, and the empty state.

### Modified Capabilities

- `wishem/host-nodejs/model-folder`: the storage subsystem gives its problems to a function of the caller, with the line, the column, and the thing.
- `wishem/design-system/component-catalog`: the table, the tabs with content after a label and with kept panels, the problems panel, and their specimens. The toolkit package exports `Table`.
- `wishem/workbench/wish-box`: the wish box is the tab `Wishes` of the dock.

## Impact

- Packages: `core`, `host-nodejs`, `ui`, `workbench-app`. `@thrashplay/wishem` (`wishem workbench`) gets the panel through the start of `workbench-app`. `@thrashplay/wishem-three-renderers` and `@thrashplay/wishem-docs-check` depend on `workbench-app` and get a patch.
- `host-nodejs` gets the dependency `jsonc-parser` (MIT, no dependencies) for the position of a JSON fault and of a JSON path. It goes in the catalog of `pnpm-workspace.yaml`.
- The record of the workbench holds the `problems/set` inputs. The agent does not count them as changes.
- No new process, store, or package. The component diagram of the page gets the problems panel.
