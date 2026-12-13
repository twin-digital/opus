---
issue: https://github.com/twin-digital/opus/issues/1649
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A person cannot make a component type or a field in the workbench page. The reviewer of #1613 wrote 2 definition files with 10 IDs by hand, and wrote them again to add two fields (finding F1, change 2). The store already has the inputs to add and remove a type and a field. Only the controls are missing, and no input changes a label.

## What Changes

- `core`: the store gets two inputs, `set-component-type-label` and `set-field-label`. Each changes one label and keeps each value. `storeInputs` gets `setComponentTypeLabel` and `setFieldLabel`.
- The product panel gets the section `Component types` with the button `New component type`. It asks for a label, makes the ID, sends `add-component-type` to the store of the select `Model`, and opens the new type in the component type panel. The model folder storage writes the definition file, as for each other change of the store.
- The component type panel can change the type:
  - `Rename` changes the label of the type.
  - `Remove component type` removes a type that no entity and no asset uses, after a check. While the type is in use, the panel refuses with a message that gives the count, and sends nothing.
  - `Add field` asks for the label, the field type, and the values that the field type needs: the accepted media types of a `bytes` field, and the asset type of an `asset` field and of an `asset-list` field.
  - Each field row gets `Rename` and `Remove`. A removal that loses values asks first, and gives the count of the entities and the assets that have a value.
- Each control sends store inputs through the link. The changes reach a running product as each other change of the model does.
- The style guide shows each new control in each state, in light and dark. The specifications, the READMEs, the designer guide, and the test guide of the milestone give the controls.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the inputs `set-component-type-label` and `set-field-label`.
- `wishem/workbench/component-type-panel`: the fields are editable; add, rename, and remove a field; rename and remove the type; the focus order.
- `wishem/workbench/product-panel`: the section `Component types` and `New component type`.
- `wishem/design-system/component-catalog`: the specimens of the new controls.

## Impact

- Packages: `core` (two inputs), `workbench-app` (the controls, the style guide, an e2e mode, a guide test). The dependents of `core` and of `workbench-app` get patch changesets.
- No new package, process, store, or dependency. No change of a file format: the definition file has the same form, and its name stays `<ID>.json` after a rename.
- Out of scope: a change of the type of a field, a list of the component types (#1661), fields in the source of a script (#872), and the requirement list of a `component` field.
