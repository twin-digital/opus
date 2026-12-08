---
issue: https://github.com/twin-digital/opus/issues/1567
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

An undo of a wish that added a field and a script that writes it can pause the running product with a script error (#1567). The undo sends the removal of the field to the product construct directly, and the old code reaches it later through the script files. A tick between the two runs the script of the wish against a model with no such field, and the store refuses the write. The same fault can occur when a wish removes a field before it writes the script.

## What Changes

- The update subsystem runs no handler of a script while the prop map of the script names a field ID that its component type does not have. Such a script **waits**. A reload that changes the prop map, or the return of the field, ends the wait.
- Each event of a waiting script is dropped: `start`, `enable`, `disable`, `time/advance`, `changed`, `reload`, and a custom name of `update/send`. A wait is not a fault: nothing is held, the time does not pause, and the other scripts run.
- The part `update` holds `waiting`: for each waiting script, its name, its component type, and the props whose fields are missing. A rewind and a replay give the same `waiting`, because it comes from the model and the code version of the record.
- The scripts port tells a listener about each new wait. The product construct prints `the script <name> waits for the field <ID> of the prop "<prop>"` (one clause for each missing field).
- The product panel of the workbench shows the wait: the catalog `Callout` (variant `warning`, title `Script waits`) in the group of each component of the type, and the badge `Script waits` (variant `warning`) on the item of each such entity in the entity list. No new design token.
- The style guide shows the two new specimens. The README of `update`, `construct-manager`, and `workbench-app`, the architecture document, the glossary, the designer guide, the agent guide `script-api.md`, and the milestone document `script-packages.md` describe the wait.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/update-subsystem`: the part `update` holds `waiting`; a script waits while its prop map names a missing field; a waiting script gets no event; the scripts port tells each new wait.
- `wishem/workbench/construct-manager`: a product construct prints the wait of a script; an undo of a wish that added a field keeps the product running.
- `wishem/workbench/product-panel`: the inspector shows a waiting script on its component; the list marks the entity of a waiting script.
- `wishem/design-system/component-catalog`: the warning callout of a waiting script in the inspector, the warning badge in the entity list, and their specimens in the style guide.

## Impact

- `update` (`src/part.ts`, `src/update.ts`, `src/events.ts` or a new `src/waiting.ts`, `src/scripts-port.ts`, `src/index.ts`): a new member of `UpdatePart`, a new exported type `WaitingScript`, and the option and method `onWait` of the scripts port.
- `construct-manager` (`src/product-construct.ts`): the wait line. Test literals of `UpdatePart` in `construct-manager` and `workbench-app` get `waiting: []`.
- `workbench-app`: `ProductTool`, `ProductPanel`, `EntityList`, `EntityInspector`, `src/tools/script-fault.ts`, the style guide, and a Playwright guide test.
- `agent`: the guide topic `script-api.md` only.
- No change of the model, of the record format, or of the store.
