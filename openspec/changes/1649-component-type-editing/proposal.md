---
issue: https://github.com/twin-digital/opus/issues/1649
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The workbench cannot make a component type or a field. The review #1613 (finding F1) wrote two definition files with ten IDs by hand, and wrote them again to add two fields. The store already has the inputs. Only the controls are missing.

## What Changes

- The product panel gets the control `New component type`. The person types a label and confirms. The page makes the ID, sends `add-component-type`, and opens the component type panel of the new type.
- The component type panel gets `Add field`: the label, the field type, and the values that the field type needs (the media types of a `bytes` field, the required component type of an `asset` or `asset-list` field).
- Each field row of the panel gets `Rename` and `Remove`. A removal that loses values asks first and gives the number of entities and assets that have a value.
- The heading of the panel gets `Rename`. The panel gets `Remove component type`. While a component has the type, the panel refuses the removal with a message that gives the number of entities and assets.
- `core` gets the store input `set-label`. It changes the label of one component type or of one field, and keeps each value.
- The controls work for the model of the panel: the product model or the workbench model. Each change works while the product runs.
- The style guide shows each new control in each state, in light and dark mode, with screenshot tests and axe tests.
- The test guide of the milestone Manual game creation R1 gets the steps of the controls.

Not in scope: a list of the component types (#1661), a change of the type of a field, fields in the source of a script (#872), and an editor for the `requires` list of a `component` field.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the new input `set-label`.
- `wishem/workbench/component-type-panel`: the field rows are controls; `Add field`, `Rename`, `Remove`, and `Remove component type`; the panel of a new type.
- `wishem/workbench/product-panel`: the control `New component type`.
- `wishem/design-system/component-catalog`: the new components and their style guide specimens.

## Impact

- `@thrashplay/wishem-core`: one new store input and one new payload type.
- `@thrashplay/wishem-workbench-app`: new components, changes of `ProductPanel`, `ComponentTypePanel`, `ProductTool`, `ComponentTypeTool`, and `Page`, style guide specimens and baselines, and a Playwright guide spec.
- `@thrashplay/wishem-workbench-archive` and each other dependent of `core`: version bump only.
- No change of the model folder storage, of the definition file format, or of the live product path.
