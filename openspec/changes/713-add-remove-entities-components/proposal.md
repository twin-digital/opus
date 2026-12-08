---
issue: https://github.com/twin-digital/opus/issues/713
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The product panel changes values only. A person cannot make or remove an entity or a component in the page. The usability review #1613 (finding F1, change 1) wrote `state.json` by hand, with IDs that the reviewer made. In a new project, the list says `No entities yet.` and has no control. The store already has the inputs `add-entity`, `add-component`, `remove-entity`, and `remove-component` (#874). Only the controls are missing.

## What Changes

- The entity list gets the maker button `Create entity`: in its header, and below the text `No entities yet.` when the model has no entity. A press sends one `<store>/add-entity` input with a new entity that has no component. The page makes the ID (`e_<UUID>`). The new entity is selected, and the focus goes to the select `Component type` of the inspector.
- The inspector gets the row `Add component` below the last component: the select `Component type` (the component types of the model of the panel) and the button `Add component`. A press sends one `<store>/add-component` input with a new component of that type, with no field value. The page makes the ID (`c_<UUID>`).
- The inspector gets the button `Remove entity` beside the heading, and the button `Remove` in each group of a component.
- A removal that drops no value and breaks no reference sends its input at once. Else the page shows a check first (`RemoveCheck`): the number of values that the removal drops, and each field that names the thing.
  - A `reference` value or a `reference-list` item of a different entity or asset that names the entity blocks the removal: the store refuses it. The check lists each such field with a button that selects its owner, and has no `Remove` button.
  - A `component` value in the part `product` or the part `store` that names a removed component does not block. The check lists each such field: it shows as not valid after the removal.
- Each control works with the keyboard, with the model `Product` and with the model `Workbench`, and while the product runs. With no input port, each control is disabled. Each add and each removal is one input, so a rewind of the workbench undoes it.
- A new style guide group `structure` shows the controls and the check in each state.
- A new Playwright project `structure` runs the test guide on the server `run`.
- The README of `workbench-app` and the designer guide describe the controls.

#1654 adds the duplicate, the right-click menu, and the keys. #840 adds the order. #1665 adds the rename. #1649 makes component types and fields.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the controls that create and remove an entity, add and remove a component, the check before a removal, the focus, and the state of each control.
- `wishem/design-system/component-catalog`: the remove check, the structure controls of the entity list and the inspector, and the style guide group `structure`.

## Impact

- `workbench-app`: `src/components/removal.ts` (new), `src/components/RemoveCheck.tsx` (new), `src/components/new-id.ts` (new), `src/components/EntityList.tsx`, `src/components/EntityInspector.tsx`, `src/components/ProductPanel.tsx`, `src/tools/ProductTool.tsx`, their tests, `src/style-guide/sections/components/StructureSpecimens.tsx` (new), `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts`, the screenshots `components-structure-{light,dark}.png` (new) and `components-product-{light,dark}.png`, `tests/structure.guide.spec.ts` (new), `playwright.config.ts`, `README.md`.
- Docs: `nodejs/wishem/docs/designer-guide.md`.
- No new package, no new dependency between packages, no new process, no new port, no change of the model schema, of a store input, of the agent, or of a renderer.
