---
issue: https://github.com/twin-digital/opus/issues/973
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The milestone `[WSH] Static sprite pipeline` (#492) moves images from step to step as a **list**. Each item holds the image, a reference to the candidate that it comes from, and notes. The model has no field type for such a list: `core` has nine field types, and each list type (`reference-list`, `asset-list`) holds only IDs (`core/src/model.ts`). The later issues of the milestone (#974, the batch of a generator, and #975, `eachImage` and the guide topic) push and read such lists, so they need this type first.

## What Changes

- A new field type `image-list`. Its value is a JSON list of items. Each item is an object with `image` (a content hash), `candidate` (optional: the ID of an asset of the same model), and `notes` (a record from a note name to a string, a finite number, or a boolean). The order is part of the value. An item can repeat. `[]` is a value, and it differs from no value. The field has no `accept` and no `requires`.
- The validation checks each item. The candidate of an item is a use of its asset: the store refuses `remove-asset` while an item names the asset. `candidate` is optional, which changes the Agreed item of #492 that says that each item holds a reference to its candidate.
- A store with a byte index refuses an item whose image has no entry, or has a media type that is not `image/*`.
- The store inputs `set-field` and `clear-field` apply to an `image-list` field. The list inputs `add-reference` and `remove-reference` do not apply, because an item has no ID.
- A requirement item of a `component` field can have the type `image-list`. A list field cannot push into a field of one image, and one image cannot push into a list field: the reference is not valid, as for each other type that is different.
- A write through a reference to an `image-list` field replaces the list of the target with the written list.
- The image of each item counts as a hash of the model for the byte storage: the start, a read of `state.json`, and a product build hold its bytes. An item image has no asset file. Its bytes are in the hidden store, as the bytes of a `bytes` value of an entity. A start with an item image that has no bytes does not fail: it prints one warning for each such item, and the panel shows the image as `not shown`. Issue #1271 plans the files that a clone gets for item images.
- The generated types of a script and of a React view give an `image-list` member the type of a list of items. `productChanges` sends an `image-list` value after the assets that its items name, and clears it before a removal that it blocks.
- The tools of the agent take the new type (`addComponentType`, `addField`, `setField`, `addEntity`, `addComponent`), `query` counts each candidate as a use, and the guide topics `model-contract`, `assets`, `script-api`, and `view-api` give the type.
- The product panel shows an `image-list` field with the images of its items, the candidate, and the notes of each item, and a button `Clear`. The assets section counts each candidate as a use. The style guide shows the new row.
- `concepts.md`, `glossary.md`, the designer guide, the architecture document, and the READMEs describe the type.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the field type `image-list`, its items, its candidate, its notes, and a requirement item of the type `image-list`.
- `wishem/core/store`: the inputs on an `image-list` field, the removal of an asset that an item names, and the byte index check of the item images.
- `wishem/scripts/script-contract`: the type of an `image-list` member in a script, and a write through a reference that replaces a list of images.
- `wishem/renderer-html/view-types`: the type of an `image-list` member and value in a React view.
- `wishem/workbench/construct-manager`: `productChanges` with `image-list` values.
- `wishem/host-nodejs/byte-storage`: the item images are hashes of the model, with no asset file, and a start with no bytes for one gives a warning.
- `wishem/distribution/product-build`: a build holds the bytes of the item images.
- `wishem/agent/tool-server`: the change tools take an `image-list` field; `query` counts candidates as uses.
- `wishem/agent/guide`: the topics give the new type.
- `wishem/workbench/product-panel`: the row of an `image-list` field, and the uses of the assets section.
- `wishem/design-system/component-catalog`: the field row of a list of images and its specimens.
- `wishem/architecture/diagrams`: the text of the entity diagram of the model folder and of the hidden byte store.

## Impact

- `core`: `src/model.ts`, `src/validate-model.ts`, `src/byte-index.ts`, `src/store.ts`, `src/index.ts`, `README.md`.
- `scripts`: `src/types.ts`, `src/script-types.ts`. `renderer-react`: `src/view-types.ts`. `update`: `src/through.ts` (types and tests). `construct-manager`: `src/product-changes.ts`.
- `host-nodejs`: `src/model-bytes.ts`, `src/model-folder-storage.ts`. `product-build`: a test.
- `agent`: `src/tools/schemas.ts`, `src/tools/query.ts`, `src/mcp.ts`, guide topics.
- `workbench-app`: `FieldRow`, `EntityInspector`, `ProductPanel`, `assets.ts`, the style guide (group `product`), its screenshots, the e2e mode `--image-list` (port 4205), a real-process test and a Playwright test.
- Docs: `docs/glossary.md`, `docs/concepts.md`, `docs/designer-guide.md`, `docs/flow/ports.md`, `docs/architecture/README.md`, `docs/architecture/render.mjs` (text only), and the container table of `docs/architecture/README.md`, and the READMEs of the changed packages.
- No new package, no new dependency between packages, no new process, no new input type, and no new store.
