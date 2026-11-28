---
issue: https://github.com/twin-digital/opus/issues/841
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

The milestone `[WSH] Scripts` (#839) runs the handlers of scripts in the order of the entities and of their components, and gives no event to a disabled entity or component. The model has no order of components, no ID of a component, no second component of one type, and no `enabled` flag. This change gives the model these things first, so that #843, #844, and #845 can use them. #842 is on `main`: the sidecar of a view maps the names of its props to field IDs, and this change gives each component of a type the props of that map.

## What Changes

- **BREAKING** In the model, `components` of an entity is an ordered list. Each component has an ID with the prefix `c_` and a UUID, a component type (`type`), the flag `enabled`, and its `fields`. An entity can have more than one component of one type.
- **BREAKING** An entity has the flag `enabled`. The default value of `enabled` is `true` for an entity and for a component. The validated model always holds the flag.
- **BREAKING** The inputs `set-field`, `clear-field`, `add-reference`, and `remove-reference` address a component by its ID. `set-field` does not add a component.
- New store inputs `set-entity-enabled` and `set-component-enabled`. A change of `enabled` is an input, so the record holds it.
- The model files of the sample product, of the workbench, and of the test fixtures use the new form.
- The update subsystem runs a native behavior one time for each enabled component of its type, in the model order and then in the order of the components. It skips a disabled entity and a disabled component.
- The construct manager sends a change of `enabled` to each product construct as an input, and compares the components of an entity by their IDs.
- The React renderer, the PixiJS renderer, and the Godot renderer draw one view for each enabled component, in the order of the components, and the entities in the model order. They draw nothing for a disabled entity or a disabled component. Each component gets its props from the prop map of the view of its type. The mark and the hit test of a drawn view also give the ID of its component.
- **BREAKING** The view tools of a React view (`wishem.setField`) send the ID of the component, with the field that the prop map gives for the name.
- The product panel shows the components of an entity in their order, each with the short form of its ID, and a check box `Enabled` for the entity and for each component. A disabled entity has the badge `Disabled` in the list.
- The architecture document (the entity diagram and the component diagram of the page), the glossary, and the concepts describe the new form.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the list of components, the ID of a component, the flag `enabled`, and the order of entities and components.
- `wishem/core/store`: the field inputs address a component by ID, and the two inputs of `enabled`.
- `wishem/update/update-subsystem`: a native behavior runs for each enabled component of its type.
- `wishem/sample-product/model`: the model folder in the new form, and the exported IDs of the components.
- `wishem/workbench/construct-manager`: the changes of `enabled` and of the list of components.
- `wishem/renderer-html/renderer`: the order of the pictures, a disabled entity or component, and the mark of the component.
- `wishem/renderer-html/views`: `setField` addresses the component of the view, and the picture of a held entity follows the order of its components.
- `wishem/renderer-pixi/renderer`: the order of the display objects, a disabled entity or component, and the component at a point.
- `wishem/renderer-godot/renderer`: the order of the nodes, a disabled entity or component, and the component at a point.
- `wishem/workbench/product-panel`: the order of the components, the check boxes `Enabled`, and the inputs by component ID.
- `wishem/design-system/component-catalog`: the entity list, the inspector, and their specimens in the style guide.
- `wishem/architecture/diagrams`: the entity diagram of the model folder.

## Impact

- Packages: `core`, `update`, `sample-product`, `workbench`, `construct-manager`, `renderer-react`, `renderer-pixi`, `renderer-godot`, `workbench-app`. The tests and the fixtures of `host-nodejs`, `command`, `clock`, `hub`, `product-build`, `pixi-page`, `three-renderers`, `workbench-archive`, and `docs-check` change to the new form.
- Each model folder that a person made before this change is not correct after it. The change migrates each model folder of the repository. Wishem has no user outside the repository.
- No package, process, or dependency between packages is added or removed.
- #713 adds the inputs that add and remove a component. #840 adds a control that changes the order.
