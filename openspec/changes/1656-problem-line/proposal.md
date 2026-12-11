---
issue: https://github.com/twin-digital/opus/issues/1656
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F6) expects each problem of a model file with the file and the line. #1636 gives the line in the problems panel. Three parts are not complete: a duplicate ID of an entity has the line of its `id` value, the terminal line has no line, and the cost of the location on a large file is not known.

## What Changes

- A problem of two entities (or two assets) with one ID names the whole second owner. The row gets the line of the start of the second entity.
- The terminal line of a problem with a line is `wishem: problem in <file>:<line>:<column>: <message>`.
- The message of text that is not valid JSON has no `(line N)` when `jsonc-parser` gives the position. The terminal line and the row then have one line, the line of `jsonc-parser`.
- The storage subsystem prints the located problems, not the problems before the location.
- A timing test measures the read of a 2 MB `state.json` with a problem, with and without the location. When the location adds more than 20 %, a cheaper location replaces `parseTree`. The design records the numbers.
- Acceptance tests at the level of the storage subsystem give the lines of AC 1 to AC 4.
- The specification `wishem/host-nodejs/model-folder` and the test guide of the milestone give the line in the panel and in the terminal.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/host-nodejs/model-folder`: a problem of an entity as a whole has the line of the start of the entity; the terminal line names the line and the column; the location of the problems has a limit of time.
- `wishem/host-nodejs/cli`: the terminal line of a parse failure names the line and the column.
- `wishem/core/model`: the problem of two entities or two assets with one ID has the path of the second owner.

## Impact

- `nodejs/wishem/core/src/validate-model.ts`: the path of the duplicate ID problem of an owner.
- `nodejs/wishem/host-nodejs/src/format.ts`, `read-model-folder.ts`, `model-folder-storage.ts`: the terminal line, the parse failure message, and the location.
- Each caller of `formatProblem` that gives a problem with a line prints the line. These callers are in `host-nodejs`, `command`, `product-build`, `workbench-app` (scripts), and `three-renderers`. Their tests that expect `(line N)` change.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: the steps of the problems panel.
- No UI change. No new dependency.
