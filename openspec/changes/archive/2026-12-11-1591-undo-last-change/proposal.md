---
issue: https://github.com/twin-digital/opus/issues/1591
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The marker of the milestone `[WSH] Assets` (#894) has this step: "A person selects undo in the workbench. The renderers draw the old image again, and the file has the old content." The workbench has no control for this step. `Undo last wish` is disabled when no wish made a change. `Step back` acts on the ticks of the running product. Only a raw `hub/rewind` through the link restores the file today (#1591).

The review #1613 (finding F7, change 6) gives the same gap for each change by hand. The milestone `[WSH] Manual game creation R1` (marker #1634) covers that finding. #1655 adds redo, the keys, and the rule for one step on top of this change.

## What Changes

- The agent package gets the model subsystem `changes`. Its part names the last change that no wish made, and the last undo of such a change. A runner reads the record of the hub, finds that change, and reports it to the part.
- The input `changes/undo` from the page asks for the undo of the change that the part names. The runner sends `hub/rewind` to the input before the change, and reports the result. A rewind restores the model, the code files, and the asset files, as it does today.
- The workbench page gets the bar `Changes` below the views, above the main area. It has the button `Undo last change` and a line that names the change. A refusal shows `Not undone.` and the problem.
- The start script of the workbench adds the subsystem and the runner.
- The test guide of the milestone `[WSH] Assets`, the designer guide, and the READMEs give the button.

## Capabilities

### New Capabilities

- `wishem/workbench/change-undo`: the last change that no wish made, the input `changes/undo`, the rewind, the refusals, and the bar `Changes` of the page.

### Modified Capabilities

- `wishem/design-system/component-catalog`: the new component `UndoBar` and its states.

## Impact

- `@thrashplay/wishem-agent` (private): the subsystem `changes`, the runner, and their exports.
- `@thrashplay/wishem-workbench-app` (private): the start script, `UndoBar`, the tool of the page, the style guide.
- Docs: `nodejs/wishem/docs/milestones/assets.md`, `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md` (the change runner in the agent subsystem), the READMEs of the two packages.
- No new package, no new dependency between packages, and no change of the C4 container level. The architecture document gets the change runner at the level of the agent subsystem.

## Out of scope

- Redo, the keys Ctrl+Z and Ctrl+Shift+Z, a mark of the limits of a step in the record, and one list for wishes and changes by hand (#1655).
- A list of the history.
- An undo of a change of the packages, of a secret, or of a start of a product construct.
