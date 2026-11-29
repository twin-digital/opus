---
issue: https://github.com/twin-digital/opus/issues/844
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

The milestone `[WSH] Scripts` (#839) gives this result: "A person edits the script while the product runs. The new code runs at the next event. The live state is not reset." After #843, a product construct process loads its scripts one time at its start. A change of a script needs a Stop and a Run, and the Stop and the Run reset the live state. The **Agreed** recovery from a fault ("the designer corrects the script, the reload loads it, and the designer continues the construct") also needs a reload.

## What Changes

- Each product construct process watches the folder of its product scripts. When a script file changes, the process loads the new code with no restart, in the same process and under the same permission model (D18 of #843).
- A reload is the input `update/reload` in the record, at the position where the code changed. The live state stays. The construct does not send `start` again.
- The new event `reload` goes to each started, live component of the component type of each changed script, in the model order. A script can have a handler of `reload`.
- A script folder that does not load, or does not pass the check, does not replace the code that runs. The input `update/reload-failed` records the error in the part `update`, the terminal shows a line, and the run controls show the error.
- Question 1 of #839 (a replay across a reload): the construct keeps each version of the code that it loaded. A rewind, a step back, and a replay in the same process apply each recorded input with the code of its position. After a rewind, the construct runs the current code from the next input. A replay in a hub that does not have a version of the record, or that has other code for it (a different digest), fails with an error that names the version.
- A reload while a fault is held does not clear the fault. The designer presses `Resume`, and the held `reload` events come in the input of the clear. The line of a fault in the run controls tells the designer to press `Resume` after the correction, not `Stop` and `Run`.
- The container diagram shows that the product construct process reads and watches the product scripts folder, and that the designer edits it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/scripts/script-contract`: the event `reload`, the version and the digests of the scripts of a folder, the watch of a folder, and the rule of a reloaded script.
- `wishem/update/update-subsystem`: the inputs `update/reload` and `update/reload-failed` (also while a fault is held), the event `reload`, the version of the code in the part `update`, the code of each position in a rewind and a replay, and a reload while a fault is held.
- `wishem/workbench/construct-manager`: a product construct process reloads a changed script while it runs, a step back keeps the current code, and a reloaded script runs with the permission model of its process.
- `wishem/workbench/run-controls`: the line of a failed reload, and the line of a fault after a reload.
- `wishem/design-system/component-catalog`: the style guide shows the line of a failed reload.
- `wishem/host-nodejs/cli`: `wishem start` reloads a changed script.
- `wishem/architecture/diagrams`: the container diagram shows the watch of the product scripts folder and the edits of the designer.

## Impact

- Changed packages: `scripts`, `update`, `construct-manager`, `workbench-app`. Packages whose behavior changes through a dependency: `command` (`wishem start`), `workbench-archive` (`wishem workbench`), and `product-build` (the part `update` of a build gets the new fields).
- No new package, no new process, and no new dependency between packages. The container diagram changes the label of one relationship and gets one new relationship.
- The change builds on #843, which is merged. See `design.md`, "What this change takes from #843" and "Reconciliation with main".
