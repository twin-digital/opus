# Design record

This file holds the text that no implementer needs: the facts that the planner checked, the alternatives, and the reasons. The plan was made on 2026-12-05 from `main` at 98c27b6d.

## Facts checked on main

- `core/src/model.ts:4-17`: eight field types; no list of assets.
- `host-nodejs/src/start-construct.ts:256`: `createStore({ model: first, byteIndex: BYTES_ID })` for the store `store`, and line 289 gives its storage subsystem `byteIndex: BYTES_ID` and `firstBytes`. The code of the asset files is the same for the two stores.
- `agent/src/tools/schemas.ts`: `targetSchema` is `workbench` or `product` for `putImage`, `addAsset`, and `removeAsset`. `workbench-app/src/start.put-image.test.ts` "keeps an SVG image of the workbench" puts bytes into the part `bytes`. No test adds an asset of the workbench with an asset file.
- `workbench-app/src/tools/ProductTool.tsx`: the select `Workbench` gives the part `store` to `ProductPanel`, and the assets section shows its assets. `useImport` shows `An import adds an asset to the product.` with `Workbench`.
- `nodejs/wishem/.gitignore` already ignores `/workbench/model/.wishem/`.
- The archived change 900 put "an import to the workbench model" under "Not in this change".
- The issue #955 has no comment. The brief #954 has no comment.

### Code that this change builds on

- `core/src/model.ts`: `FieldType` has eight types. `FieldValue` is `string | number | boolean | readonly Id[]`. `requires` is `Id | FieldRequirement[]`.
- `core/src/validate-model.ts`: one pass reads the definitions, then `readOwners` reads the entities and the assets. A `reference-list` value is checked item by item (`checkId`, a `Set` for repeats, then `references` for the second pass). An `asset` value goes to `assetUses`, which the second pass checks with `assets.find` and `requires`. Each value calls `type.fields.find` (bug #1227), and each use calls `assets.find`.
- `core/src/store.ts`: `locateList` refuses each field type other than `reference-list`. `addReference` checks `part.entities`. `removeAsset` and `removeComponent` refuse through `check(next)`, so a validation error of a use blocks them.
- `scripts/src/script-types.ts` `propType` and `renderer-react/src/view-types.ts` `valueType`/`propType` give an unknown type its own name, so `asset-list` would give the TypeScript type `asset-list | undefined`, which is not valid.
- `construct-manager/src/product-changes.ts` `namedBy` gives the entities and the assets that a value names. It has no branch for a list of assets, so a list value would not wait for its assets.
- `agent/src/tools/query.ts` and `workbench-app/src/components/assets.ts` (`assetUses`) count only `asset` values.
- `workbench-app/src/components/FieldRow.tsx` has the list control for `reference-list` (`options`, `onListChange`, the focus plan). `asset-field.ts` gives the options of an `asset` field. `Thumbnail` is a 48-pixel square.
- The assets of the workbench model: `startConstruct` gives the store `store` the byte index `bytes` and a storage subsystem with `firstBytes` (`host-nodejs/src/start-construct.ts`), `putImage` and `addAsset` take the target `workbench`, the hub server serves `/bytes/<hash>` from both byte indexes, and the select `Workbench` of the panel shows the assets of `store`. No requirement and no test with real processes covers an asset file in the model folder of the workbench.

## Alternatives

### The name of the type

- `asset-list` (selected): it follows `reference-list`, and the guide and the generated types already pair `reference` with `reference-list`.
- `asset-references`, `assets`: rejected. `assets` is the name of the collection, and a second form of name makes the table of types harder to read.

### The inputs of one item

- The same `add-reference` and `remove-reference` (selected): the panel, the hub record, the undo notes of the agent, and the tests of the list control already use them. The payload keys stay.
- New inputs `add-asset-reference` and `remove-asset-reference`: rejected. Two more input types with the same rules, two more `StoreInputs` functions, and a second path in the panel.

### What `remove-asset` does to a list item

- Refuse, as for an `asset` value (selected): one rule for each use of an asset, and the store never changes a value that the input did not name. The same rule holds for `remove-entity` and a `reference-list`.
- Remove the item from each list: rejected. An input would change values that it does not name, so a rewind of one input restores more than one thing, and the `asset` field would follow a different rule.

### The panel row

1. The list control with a thumbnail in each item (selected): the designer sees the image of each candidate; it reuses `Thumbnail` and the list control.
2. The list control with text only, as `reference-list`: rejected. In the milestone of image generation, the IDs of candidates do not say which image each one is.
3. A grid of thumbnails: rejected. It is a new component with new focus rules, and the gallery is out of scope in #954.

### An import into the workbench model

- Keep the import to the product (selected): #900 deferred it, #954 makes candidates through a generation and not through an import, and the issue names the storage subsystem, not the import. A later change can add it with no change of this design.
- Import into the model of the select: rejected for this change. It changes an agreed requirement of `wishem/workbench/import` and the import route, and no item of #955 or #954 needs it.

### Agent tools for one item

- `setField` with the whole list (selected): the same as `reference-list`. A generator appends in its own script.
- `addReference` and `removeReference` tools: rejected. Not needed by #954, and each tool is one more line in the system prompt.

### #1227

- Fix it in Task 1 (selected): the change adds a lookup for each item in the same loop, so a scan for each item would make the fault larger. The fix is small and has a known test method (#917).
- Leave it: rejected for the reason above.

## The size of the plan

The outline had 6 tasks. One part (the assets of the workbench model) could merge alone, but it has no production code: it is tests and docs of code that `main` has, and its test guide joins it with the list field (a list of the workbench names assets of the workbench with bytes). The plan keeps it in this change (rule 3 of "The size of a plan" lets the lead agent decide). The lead agent ruled on 2026-12-05 that each result for a workbench asset is a result after the change, and that a fault that a test finds is fixed in this change.

## The UI option

The list control of a list of references, with a thumbnail in each item (selected). The designer sees which image each candidate is, the row uses the components of the catalog (`Thumbnail`, `Button`, the native select of the list control), and the behavior (focus, saving, refusal) is the behavior of the list control that tests cover. The two other options are in "The panel row" above.

## Risks

- A long list of candidates makes the row tall. The row lists each item, and the panel scrolls. A gallery is later work (#954 "Not in scope").
- The thumbnails of a long list load many images. `Thumbnail` uses `loading='lazy'`, and the browser keeps each hash.
- A rename of `reference` in `ReferencePayload` would be clearer for assets. The key stays `reference`, so that no input and no record changes form.
- The list has no cap on its length. #954 keeps each candidate, so `outputs` grows by one for each generation. The removal of old candidates is #902.

## Overlap with #969

Checked on `origin/969-package-inputs` (head 01372b08) against `origin/main`. The files that #969 and this change both change: `workbench-app/scripts/e2e-server.ts`, `playwright.config.ts`, `.gitignore`, `src/e2e-server.modes.test.ts`, `README.md`; `core/README.md`; `agent/README.md`; `host-nodejs/README.md` (new section "The package storage"); `docs/glossary.md`; `docs/architecture/render.mjs` and `README.md`; the spec `wishem/architecture/diagrams` (#969 MODIFIES "The container diagram of the runtime units" and "The component diagram of the page"; this change MODIFIES only "The entity diagram of the model folder") and the spec `wishem/design-system/component-catalog` (each change ADDS its own requirements). #969 does not change `core/src/store.ts`.

## An example of a refused removal

`remove-asset` of a candidate in the list:

```json
{
  "ok": false,
  "reason": "invalid",
  "problems": [
    {
      "message": "Entity e_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e has the field \"outputs\" of \"Generator\", which has an item at the index 0 that refers to the asset \"a_7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f\", and no asset has that ID",
      "path": ["entities", 0, "components", 0, "fields", "fld_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", 0]
    }
  ]
}
```
