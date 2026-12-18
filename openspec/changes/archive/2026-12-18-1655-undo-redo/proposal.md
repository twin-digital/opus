---
issue: https://github.com/twin-digital/opus/issues/1655
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F7, change 6) found that Ctrl+Z on the workbench page does nothing. #1591 added the button `Undo last change` for the last change that no wish made. A person still has no redo, no keys, and no undo of a wish in the same list. Two saves of one program can join into one step, and an undo can remove the result of a script or a task with no note (#2070).

## What Changes

- One list of steps for undo and redo. A step is one change input, one group of inputs of one action of the page, or one wish. The record marks the limits of a group with the input `changes/group`.
- The undo stops at an input that it cannot remove safely: a start of the run, a change of the packages, the result of a script or of a task, a wish that is not the last step, and the start of the record. The bar names the limit.
- The rewind of an undo carries a mark in the record: `step: 'undo'` and the target of its redo. A redo is a rewind to that target, with the mark `step: 'redo'`. The redo is there until a new step.
- The wish undo of the agent runner also marks its rewind. A wish is one step of the same list: the bar sends `agent/undo` for it, and `Undo last wish` stays.
- **BREAKING** (private packages only): the part `changes` holds `last`, `limit`, `next`, and `action`. `last.items` and `undo` are gone. The page and the tests change with it.
- The bar `Changes` has two buttons, `Undo: <step>` and `Redo: <step>`. Ctrl+Z, Ctrl+Shift+Z, and Ctrl+Y press them when the focus is not in a text box, in the code editor, or in a dialog.
- The pipeline plans of the page send group marks, so one action is one step.
- The test guide of the milestone, the designer guide, and the READMEs give undo and redo.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/change-undo`: the step list, the limits, the group marks, the redo, the wish step, the keys, the two buttons, and the test guide of the milestone.
- `wishem/design-system/component-catalog`: the undo bar with two buttons and its states.
- `wishem/hub/record`: the mark of a rewind of an undo control.
- `wishem/agent/agent-subsystem`: the rewind of a wish undo carries the mark.

## Impact

- `@thrashplay/wishem-hub` (private): `RewindPayload`, `hubInputs.rewind`, the check of the mark.
- `@thrashplay/wishem-agent` (private): the walks, the labels, the subsystem `changes`, the change runner, the mark of the wish undo rewind.
- `@thrashplay/wishem-workbench-app` (private): `UndoBar`, `ChangeUndoTool`, the keys, the group marks of the pipeline plans, the style guide, the guide tests, the README.
- Docs: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, `nodejs/wishem/docs/milestones/assets.md`, `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md` (the paragraph of the change runner).
- No new package, no new dependency between packages, no new container, and no new store. The C4 diagrams do not change.
- #2070 (FR-M2, FR-M3): this change covers both findings. #2056 stays open: a raw rewind into the window of a pending action still leaves it pending.

## Out of scope

- A list of the history that a person can read and jump in.
- An undo of the install of a package and of a secret.
- An undo over a wish into earlier hand changes (see design.md, "Open owner decisions").
- Cmd+Z on macOS.
