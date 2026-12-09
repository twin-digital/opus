---
issue: https://github.com/twin-digital/opus/issues/1434
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

The product panel names an entity by the labels of its component types, and an asset by the labels of its components. Two rooms show as `Room` and `Room`, and nine imported pictures show as `Image`. The designer cannot tell them apart without a selection of each one. The file name of an asset does not get to the page: only the storage subsystem on the host knows it.

The ruling of the lead flow for #1434 is binding for this change (R1 to R4): the name is the `string` field with the label `Name`, else the stem of the first asset file, else the type labels; the name replaces the type labels and the short ID stays; the storage subsystem of each target publishes a read-only part from the asset ID to the paths of its asset files.

## What Changes

- **The name rule (R1, R3).** One function of `workbench-app` finds the name field of an entity or an asset: the first `string` field whose label is `Name` (case and the spaces at the ends of the label are ignored), in the order of the components and then of the fields, whose value is not empty after a trim. The name of an entity is the name, else the type labels, else `No components`. The label of an asset is the name, else the stem of its first asset file, else the type labels, else `Asset`. The short ID stays.
- **Each place that shows a name or an asset text uses the rule:** the entity list, the heading of the inspector, the items and options of `reference` and `reference-list` fields, the options of `asset` fields, the items and options of `asset-list` fields, the candidate of an `image-list` item, the assets section, and the accessible names of the `Remove` buttons. An option of a `component` field keeps the label of the component type and shows its owner as `in asset <asset text>` or `in <entity name> · <short ID>`. The group legends and the `Enabled` check boxes of components keep the type labels.
- **The parts of the asset files (R2).** The workbench construct gets the read-only parts `asset-files` (after `store`) and `product-asset-files` (after `product`). Each part maps an asset ID to the paths of its asset files, in the order of the components and the fields of the asset. The first part holds the paths that the start found. After each write job whose map differs from the part, the storage subsystem sends one `<part>/set` input. The link refuses this input for each client. A construct with no storage subsystem has no such part.
- `@thrashplay/wishem-core` holds the model subsystem of the part, its input, its check, and the IDs, so the page and the host use one definition.
- A new e2e mode `--names` of `scripts/e2e-server.ts`, a fixture `tests/fixtures/names/`, and a Playwright project `names` run the test guide, including a stop, a rename of an asset file, and a start.
- The READMEs of `core`, `host-nodejs`, and `workbench-app`, the architecture document, and the designer guide describe the parts and the name rule.

No new Godot feature. No change of the core model schema.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the name rule, the parts that the panel reads, and the text of each place that shows an entity or an asset.
- `wishem/host-nodejs/byte-storage`: the parts `asset-files` and `product-asset-files`, when they change, and that no client of the link writes them.
- `wishem/host-nodejs/server`: the order of the subsystems of the hub includes the two parts of the asset files.
- `wishem/design-system/component-catalog`: the asset list, the field row of a list of assets, and the candidate text of a list of images show the label of the asset.

`wishem/workbench/construct-manager` does not change: a product construct gets no part of the asset files, and its part list does not change.

## Impact

- `@thrashplay/wishem-core` (new module `asset-files-part.ts`), `@thrashplay/wishem-host-nodejs` (`startConstruct`, the storage subsystem, the link refusal), `@thrashplay/wishem-workbench-app` (the name rule, `ProductTool`, `ProductPanel`, the field views, the e2e mode, tests, test helper `src/test/replay-record.ts`), and the dependents of these three packages (patch).
- Documents: `nodejs/wishem/docs/architecture/README.md` and `render.mjs` (the workbench construct holds the parts; the storage subsystems send the paths of the asset files), the READMEs, `nodejs/wishem/docs/designer-guide.md`.
- Open `Bug` issues: none touches the same files or behavior (#1305 is the Godot build test, #1058 is a handler result value).
