---
issue: https://github.com/twin-digital/opus/issues/895
milestone: https://github.com/twin-digital/opus/milestone/26
---

# Proposal

## Why

The milestone `[WSH] Assets` (#894) gives a product binary content, such as a PNG, that the product owns and that an entity uses. The model has no place for such a thing now: it holds only `definitions` and `entities`, and no field type can hold a content hash or the ID of an asset. This change gives the model the collection `assets` and the field types `bytes` and `asset`, so that the later changes of the milestone (#896 to #901) can store the bytes, serve them, draw them, import them, and give tools to the agent.

## What Changes

- **BREAKING** The model has a third part, `assets`, next to `definitions` and `entities`. An asset has an ID `a_<UUID>`, the flag `enabled`, and an ordered list of components, in the form of an entity. Model data can omit `assets`. The validated model always holds it. The TypeScript type `Model` has the key `assets`.
- The ID of a component is unique across the entities and the assets. Each component of an asset follows the rules of a component of an entity.
- A new field type `bytes`. Its value is a content hash `sha256-<64 hexadecimal digits>`. Its definition has the list `accept` of media types, with the wildcards `*/*` and `<type>/*`. `core` gives `acceptsMediaType` and `isBytesHash`.
- A new field type `asset`. Its value is the ID of an asset of the model. Its definition can have `requires`, the ID of a component type that the asset must have.
- `core` gives `assetComponent`: the first enabled component of one type of an enabled asset. Each later reader of a use applies this one rule for the flag `enabled` of an asset.
- New store inputs `add-asset`, `remove-asset`, and `set-asset-enabled`. The inputs `set-field`, `clear-field`, `add-reference`, `remove-reference`, and `set-component-enabled` apply to a component of an asset. The store refuses the removal of an asset that a field names.
- With the full change #874 on `main`: the inputs `add-component` and `remove-component` of #874 take an asset in place of an entity, `remove-field` also removes the values of the components of the assets, and `remove-component-type` also refuses a type that a component of an asset has. When #874 is not on `main` at that task, the task moves to a follow-up issue blocked by #874, and this change merges without it (`design.md`, "The task that needs #874").
- An asset is not live. The update subsystem runs no behavior for a component of an asset. The React renderer, the PixiJS renderer, and the Godot renderer draw no asset.
- `state.json` of a model folder holds `assets` next to `entities` when the model has an asset. The storage subsystem reads and writes it. The count line of the terminal names the assets when there is one or more.
- The construct manager sends each change of the assets of the product to each product construct as part inputs, in an order that the store accepts.
- The generated types of the props of a React view give a `bytes` field and an `asset` field as a string.
- The product panel edits a `bytes` field and an `asset` field with the text field of a `string` field.
- The glossary, the concepts, and the entity diagram of the model folder describe the asset, the entity as the live thing, the two field types, and the difference between an asset and content of the world that an asset prompt makes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the collection `assets`, the ID prefix `a_`, the field types `bytes` and `asset`, `accept` and `requires`, and the rule of a use of an asset.
- `wishem/core/store`: the asset inputs, the component inputs on a component of an asset, the refusal of a removal that a field names, and the record and the link of the assets.
- `wishem/host-nodejs/model-folder`: `state.json` holds `assets`, and a problem of an asset names `state.json`.
- `wishem/host-nodejs/cli`: the count line names the assets.
- `wishem/workbench/construct-manager`: the changes of the assets go to each product construct as part inputs.
- `wishem/workbench/product-panel`: the controls of a `bytes` field and of an `asset` field.
- `wishem/update/update-subsystem`: no behavior runs for a component of an asset.
- `wishem/renderer-html/renderer`: the renderer draws no asset, and a view gets the value of a `bytes` field and of an `asset` field.
- `wishem/renderer-html/view-types`: the types of the members of a `bytes` field and of an `asset` field.
- `wishem/renderer-pixi/renderer`: the renderer draws no asset.
- `wishem/renderer-godot/renderer`: the renderer draws no asset.
- `wishem/architecture/diagrams`: the entity diagram of the model folder shows `Asset` and the relationship "Refers to" of an `asset` value.

## Impact

- Packages with a change of code: `core`, `host-nodejs`, `construct-manager`, `renderer-react`, `workbench-app`. The tests and the fixtures of `update`, `renderer-pixi`, `renderer-godot`, `sample-product`, `command`, `clock`, `product-build`, and `docs-check` change for the new key `assets`.
- Each model folder of the repository stays correct with no change: a `state.json` with no `assets` holds no asset.
- No package, process, port, or dependency between packages is added or removed. The bytes, the byte index, and the asset files are in #896.
- Four planned changes touch the same files: #843, #844, #845, and #874. `design.md` ("Changes of the same files") gives each shared file and requirement, and "What to reconcile" gives the edits for each order of the merges.
