---
issue: https://github.com/twin-digital/opus/issues/955
milestone: https://github.com/twin-digital/opus/milestone/29
---

# Proposal

## Why

The milestone `[WSH] Image generation` (#954) keeps each result of a generator as a **candidate**: an asset of the workbench. The generator holds its candidates in the field `outputs`, a list of references to assets, in order. The model has no such field type: `core` has eight field types, and an `asset` field names one asset (`core/src/model.ts`). The code of `main` has the parts for the assets of the workbench model (the store `store` has the byte index `bytes`, and its storage subsystem keeps the asset files), but no specification and no test with real processes covers them, and no run on `main` shows that they work. This change adds the field type and makes the assets of the workbench model a specified, tested part of Wishem.

## What Changes

- A new field type `asset-list`: a list of the IDs of assets of the same model, in order, with no ID two times. An empty list is a value, and it differs from no value. The definition can have `requires`, the ID of a component type that each asset of the list must have, as an `asset` field can.
- The inputs `add-reference` and `remove-reference` of the store also apply to an `asset-list` field, with the ID of an asset. The store refuses `remove-asset` and `remove-component` when an item of a list needs the asset or the component, as it does for an `asset` value.
- The validation finds the field definition of each value and the asset of each use with a map, not with a scan (bug #1227).
- The generated types of a script and of a React view give an `asset-list` member the type of a list of strings. `productChanges` sends an `asset-list` value after the assets that it names, and clears it before a removal that it blocks.
- The tools of the agent take the new type (`addComponentType`, `addField`, `setField`), `query` counts each list item as a use, and the guide topics `model-contract` and `assets` give the new type and the assets of each model.
- The product panel shows an `asset-list` field with the list control: each item with a thumbnail, the labels, and the short ID, a button `Remove`, and a select of the assets that meet `requires` with a button `Add`. The assets section counts each list item as a use. The style guide shows the new row.
- The assets of the workbench model, with their bytes, asset files, and hidden store, are specified and tested with real processes: a write, a restart, a rewind, a hand edit, and a workbench with no product. A test that fails shows a fault that this change fixes.
- `glossary.md` and `concepts.md` describe the new field type and the assets of each model. The entity diagram of the model folder shows that a field value uses zero or more assets.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the field type `asset-list`, its values, and its `requires`.
- `wishem/core/store`: the list inputs on an `asset-list` field, and the removals that a list item blocks.
- `wishem/scripts/script-contract`: the type of an `asset-list` member in a script.
- `wishem/renderer-html/view-types`: the type of an `asset-list` member and value in a React view.
- `wishem/workbench/construct-manager`: `productChanges` with `asset-list` values.
- `wishem/agent/tool-server`: the change tools take an `asset-list` field; `query` counts list items as uses.
- `wishem/agent/guide`: the topics `model-contract` and `assets` give the new type and the assets of each model.
- `wishem/workbench/product-panel`: the row of an `asset-list` field, and the uses of the assets section.
- `wishem/design-system/component-catalog`: the field row of a list of assets and its specimens.
- `wishem/host-nodejs/byte-storage`: the assets of the workbench model and their bytes.
- `wishem/architecture/diagrams`: the entity diagram of the model folder.

## Impact

- `core`: `src/model.ts`, `src/validate-model.ts`, `src/store.ts`, `README.md`.
- `scripts`: `src/script-types.ts`. `renderer-react`: `src/view-types.ts`. `construct-manager`: `src/product-changes.ts`.
- `agent`: `src/tools/schemas.ts`, `src/tools/query.ts`, `src/mcp.ts`, `guide/model-contract.md`, `guide/assets.md`.
- `workbench-app`: `FieldRow`, `EntityInspector`, `ProductPanel`, `assets.ts`, a new `asset-list-field.ts`, the style guide (group `product`), its screenshots, the e2e mode `--asset-list`, a new real-process test and a new Playwright test.
- `host-nodejs`: a README text, and a fix only when the new test shows a fault.
- Docs: `docs/glossary.md`, `docs/concepts.md`, `docs/architecture/render.mjs`, the entity diagram files, and the architecture README, the READMEs of `core`, `renderer-react`, `construct-manager`, `renderer-pixi`, `renderer-godot`, `host-nodejs`, and `workbench-app`, and the guide topics `view-api`, `script-api`, and `renderers` of `agent`.
- No new package, no new dependency between packages, no new process, and no new input type.
