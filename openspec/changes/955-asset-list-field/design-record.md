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

The outline had 6 tasks. One part (the assets of the workbench model) could merge alone, but it has no production code: it is tests and docs of code that `main` has, and its test guide joins it with the list field (a list of the workbench names assets of the workbench with bytes). The plan keeps it in this change (rule 3 of "The size of a plan" lets the lead agent decide).
