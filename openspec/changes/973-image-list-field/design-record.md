# Design record

This file holds the text that no implementer needs: the options that the planner did not select, and the facts that it checked on `main` (dd506db9). The planner did the brainstorm alone, as its brief says.

## The form of the value

1. **A separate type `image-list` with an item object (selected).** One switch branch for each consumer. The item form is fixed, so a later step reads `item.notes.changed` with a type. An `asset-list` item is an ID, and `add-reference` and `remove-reference` work by ID with no repeats; an image item has no ID, can repeat, and a step changes the image and keeps the candidate. One type with two item forms would make each switch over the field types check the form of each item.
2. **`asset-list` with an option `items: 'image'`.** Rejected: `add-reference` and `remove-reference` work by ID with no repeats, and an image item has no ID and can repeat. Each consumer of `asset-list` would check the form of each item.
3. **Each item is an asset of the workbench.** A step would add an asset for each image that it makes. Rejected: each run of each step would add assets with no limit, and #902 (the removal of old candidates) is not done. The brief #492 says that a step keeps the reference to the candidate, not that it makes a candidate.
4. **Three parallel lists (images, candidates, notes).** Rejected: the lists can get out of step, and a write through a reference writes one name.

## The candidate

- **Required.** Rejected: an image that comes from no candidate could not be in a list, and the validation of a list in a product would need a candidate of the product.
- **A reference to an asset of the other model.** Rejected: #955 decided that a value names only an asset of its own model. The generator and its steps are all in the workbench, so the candidate is in the same model. The select step pushes one image (a `bytes` value) into the asset of the product, not a list.
- **Not a use.** Rejected: then a removal of a candidate would leave items that name no asset, and the validation would need a rule for that case.

## The notes

- **A list of texts.** Rejected: the snap step notes a number that the select step compares (#492, "Select the best").
- **Any JSON value.** Rejected: the panel could not show a nested value in one line, and a later step has no type for it.
- **A reserved note `dropped`.** Not in this change. #975 gives the guide text of a measure step.

## The bytes of an item

- **No asset file; the hidden store (selected).** The rule of a `bytes` value of an entity on `main`.
- **An asset file for each item image.** Rejected for now: `asset-files.json` ties a file to one value (asset, component, field), and a list has many images. A hand edit of such a file would need a rule for an item. A follow-up can add it if a clone with no hidden store is a problem.

## The panel

Three options, each from the tokens and the components of `main`:

1. **Read-only items and `Clear` (selected).** The items, as the list control of assets shows them (thumbnail, text, short ID), with the notes below. Simple, and the milestone has no edit of an item by the designer ("A gallery, a pick by the designer" is not in scope).
2. **Items with `Remove`.** Rejected: a removal by hand is a pick by the designer, and the next push replaces the list.
3. **A grid of thumbnails with the notes in a tooltip.** Rejected: a tooltip hides the reason of a dropped image, and #492 step 3 says that a dropped image shows its reason.

The thumbnail stays decorative, as the component catalog says on `main`. The text of the item (the candidate and the notes) gives the information for a screen reader. A label on the thumbnail needs a change of the requirement "The thumbnail", whose text is near the size limit of a requirement.

## Facts checked on main

- `core/src/model.ts`: nine field types; `FieldValue = string | number | boolean | readonly Id[]`.
- `core/src/validate-model.ts`: `agrees`, the `asset-list` branch, `assetUses`, `fieldsById`, `assetsById`.
- `core/src/store.ts`: `withFields` keeps the checked component; `removeAsset` runs `check`; `locateList` and `LIST_KINDS`.
- `core/src/references.ts`: `meetsItem` compares `field.type === item.type`.
- `core/src/byte-index.ts`: `bytesProblems` walks `bytes` fields only.
- `host-nodejs/src/model-bytes.ts` (`bytesValues`), `model-folder-storage.ts` (`bytesHashes`), `asset-files.ts` (`assetValues`): `bytes` fields only. `product-build` and `three-renderers` call `readModelBytes`.
- `update/src/through.ts`: one `set-field` for each name with the whole value; `freezeValue` copies a list. `scripts/src/lookups.ts`: the same.
- `scripts/src/script-types.ts` and `renderer-react/src/view-types.ts`: `propType` and `valueType` switch over the type.
- `construct-manager/src/product-changes.ts`: `namedBy`.
- `agent/src/tools/schemas.ts` (`valueSchema`), `query.ts` (`uses`).
- `workbench-app`: `FieldRow` (`isList`), `ProductPanel` (`targetFields`), `assets.ts` (`assetUses`), `asset-list-field.ts` (`assetListView`), `Thumbnail` (decorative).
- Ports: `workbench-app` uses 4173 to 4202 on `main`; #971 adds 4204. 4205 is free.
- `concepts.md` and `glossary.md` say "a start needs only `state.json`, `definitions/`, and `assets/`". This is not true for a `bytes` value of an entity on `main` (its bytes are only in the hidden store). This change corrects the text for both cases.

## Open bugs with no change

- #1227 (the scan of the validation): fixed on `main` (`fieldsById`, `assetsById`), and the issue is still open. The new item loop uses `assetsById` through `assetUses`, and adds no scan.
- #1213 (asset files lose a save) and #1183 (a flaky test of the asset watch): an item image has no asset file. Step 6 does not race a save.
- #1007 (a component field shows a component that nobody selected) is in the select branch of `FieldRow`. #979 is the message of a name that is not in the prop map.

## Facts of main (cause)

`validate-model.ts` copies each list value (`readOwners`), and `withFields` of the store keeps the checked copy. `meetsItem` of `core/src/references.ts` matches a requirement item only to a field of the same `type`. `throughWrites` of `update/src/through.ts` gives one `set-field` with the whole value for each name. `product-build` uses `readModelBytes`.

## Other open work

- #956 (`956-generator-guide`, finish now): `agent/src/guide-topics.test.ts`, `workbench-app/src/call-tools.guide.test.ts`, `docs/glossary.md`, the architecture README and `render.mjs`, `agent/README.md`. Text merges only.
- #1231 (`1231-player-start`, finish now): `docs/designer-guide.md`, the architecture README, `construct-manager/README.md`, `product-build/src/build/build-product.test.ts`. Text merges only; this change adds its product-build test to `build-product.bytes.test.ts`.
- #949 (`949-task-runner`, apply): its spec deltas of `wishem/scripts/script-contract`, `wishem/update/update-subsystem`, and `wishem/distribution/product-build` add requirements. This change only adds requirements to the same specs, so no MODIFIED requirement conflicts. The task runner gives `bytes.put`, which a step of #975 uses to make the image of an item.
- #974 needs from this change: the item form, `set-field` and the write through a reference of a whole list, `[]` as a value, and the generated types. #975 needs the same, and `notes` for the reason of a dropped image.
