---
issue: https://github.com/twin-digital/opus/issues/1900
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A task of a product script can add an asset to the running game (`newAssets` of a task result in the construct `play`). The asset is only in the live model. The product panel shows the assets of the saved model, so the designer does not see the new asset during the run, and no mark tells the designer that Stop removes it. The plan of #1657 (inspector live values) found this gap.

## What Changes

- The run mode of the product panel (from #1657) marks each asset that the live model has and the saved model does not have. This document calls it a run-only asset.
- In the run mode, the assets section shows each run-only asset after the saved assets, with the badge `Added in run`.
- A run-only item is in the list, but a click, Enter, or Space does not select it. The inspector does not show it.
- When one or more run-only assets show, the run mark has one more text: `An asset with the badge Added in run is in the running game only. Stop removes it.`
- After Stop, the run-only items go away.
- With no run, and with the model `Workbench (tools)`, the assets section does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the assets section shows the run-only assets with a mark during a run.
- `wishem/design-system/component-catalog`: the asset list shows the badge `Added in run`, and a run-only option is not selected by Enter, Space, or a click.

## Impact

- `@thrashplay/wishem-workbench-app` (private): `assets.ts`, `AssetList`, `ProductPanel`, `ProductTool`, the style guide, the unit tests, and `README.md`.
- This change needs the run mode, the prop `run`, and the run mark of #1657. Its apply starts after #1657 merges.
- No change to a store, an input type, or a part. No change to the C4 context or container level.
