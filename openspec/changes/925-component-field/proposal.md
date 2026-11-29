---
issue: https://github.com/twin-digital/opus/issues/925
milestone: https://github.com/twin-digital/opus/milestone/27
---

# Proposal

## Why

The milestone `[WSH] Component references` (#924) lets a field refer to a component, so that a script can write to the component that its field refers to (#926). The Static sprite pipeline (#492) needs this: an image generator in the workbench writes its bytes into an image component of an asset of the product. The model has no field type that holds the ID of a component now, and no rule that a component has the fields that a reader or a writer needs. This change gives the model the field type `component` with a requirement of fields, the check of a reference, and the lookup of its target. It also gives the product panel a select and an error state for such a field. #926 then builds the reads and the writes on them.

## What Changes

- A new field type `component`. Its value is the ID of a component (`c_<UUID>`) of an entity or of an asset.
- The definition of a `component` field can have `requires`: a list of items, each with a `name` and a `type`, and `accept` for an item of the type `bytes`. Example: `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`. The key `requires` of an `asset` field stays the ID of a component type.
- A reference is not valid when no component has its ID, or when its target does not meet the requirement. The validation gives a warning for such a reference, not an error. The model loads, the store accepts the input, and the value stays. The store does not refuse a removal or a rename that makes a reference not valid.
- A requirement item matches the first field of the target whose label is the `name` of the item exactly and whose type is the `type` of the item. An item with `accept` matches only when the field accepts each media type of the `accept` of the item.
- A reference in the workbench store can go to a component of the product store. A reference in the product store goes only to a component of the product store.
- `validateModel` gets the option `targets`: the other models that a `component` field can name. `core` gives `findComponent`, `meetsRequirement`, `checkComponentReference`, and `componentTargets`. #926 uses them for the read and the write through a reference.
- The workbench checks each reference of the workbench model against the product model at the start and at each read of the folder, and prints a warning for each reference that is not valid.
- The product panel gets the select `Model` with the options `Product` and `Workbench`. With `Workbench`, the list and the inspector show the part `store`, and each change goes to the store `store`.
- The product panel edits a `component` field with a select of the components that meet the requirement: of the part `product` for a field of the product, and of the parts `store` and `product` for a field of the workbench. A reference that is not valid shows in an error state, with the reason, until a person selects a different component, clears the field, or repairs the target.
- The generated types of the props of a React view and of a script give a `component` field as a string. The tool server of the agent takes a `component` field with `requires` in `addField` and `addComponentType`, and `query` gives the warnings of the references of the target. The guide topic `model-contract` describes the field type.
- The glossary, the concepts, and the entity diagram of the model folder describe the field type, the requirement, and a reference that is not valid.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the field type `component`, the requirement of fields, a reference that is not valid as a warning, the targets of the validation, and the lookup of a target.
- `wishem/core/store`: the store accepts a value and a removal that make a reference not valid, and the record holds the changes of a reference.
- `wishem/host-nodejs/model-folder`: the warnings of the references of the workbench model use the product model.
- `wishem/workbench/product-panel`: the select `Model`, the model and the store of the panel, the workbench model in the panel, and the control and the error state of a `component` field.
- `wishem/design-system/component-catalog`: the select `Model` of the product panel, and the field row of a `component` field in each state.
- `wishem/renderer-html/view-types`: the type of a member of a `component` field.
- `wishem/scripts/script-contract`: the type of a prop of a `component` field.
- `wishem/agent/tool-server`: a `component` field with `requires` in the change tools, and the warnings of the references in `query`.
- `wishem/agent/guide`: the topic `model-contract` gives the field type `component`.
- `wishem/architecture/diagrams`: the entity diagram of the model folder shows the relationship from a `component` value to a component, and the component diagram of the page shows that the product panel reads the part `product` or `store` and sends its inputs to that store.

## Impact

- Packages with a change of code: `core`, `host-nodejs`, `renderer-react`, `scripts`, `agent`, and `workbench-app`. The tests of `construct-manager`, `update`, `renderer-pixi`, `renderer-godot`, and `command` change.
- No package, process, port of a product, or dependency between packages is added or removed. `workbench-app` gets one test server port, 4192.
- Each model folder of the repository stays correct with no change.
- Three planned changes touch the same files: #896, #845, and #550. `design.md` ("Changes of the same files") gives each shared file and requirement, and the edits for each order of the merges.
