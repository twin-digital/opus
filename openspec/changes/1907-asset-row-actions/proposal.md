---
issue: https://github.com/twin-digital/opus/issues/1907
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The designer can select an asset and see it in the inspector (#1905). The designer cannot rename, replace, or remove an asset in the panel. The designer guide says so in its limits. The store has the inputs for this work: `set-asset-name` and `remove-asset` with `clear: true` (#1904). The `ui` package has the `Menu` component (#1906). The panel has `RemoveCheck` (#713), and the bar `Changes` undoes the last change that no wish made (#1591).

The agent can remove an asset with its uses (`removeAsset` with `clear`, #2049), and can replace a picture (`putImage`, then `setField`). The agent cannot rename an asset: no tool sends `set-asset-name`. The owner rule c619 asks for each feature for wishes and for work by hand.

## What Changes

- The agent gets the tool `setAssetName`. It sends one `<store>/set-asset-name` input with new IDs. The topic `assets` of the guide and the system prompt name the tool, and the topic gives the steps to replace a picture.
- An asset row of the assets section can be renamed: F2, a double click, or the row menu opens a name form over the row. Enter sends one `<store>/set-asset-name` input.
- The asset inspector gets `Replace image`. The designer selects a PNG, JPEG, or WebP file. The page uploads it and sends one `product/set-field` input on the image `bytes` field of the asset. The stage draws the new picture.
- The asset inspector gets `Remove asset`. Delete on a row and the row menu also remove. The check names the uses of the asset. `Remove` sends one `<store>/remove-asset` input with `clear: true`. `Undo last change` gives the asset and each cleared value back.
- Each asset row has a row menu (`Menu` of `ui`) with `Rename`, `Replace image`, and `Remove`.
- The test guide of the milestone and the designer guide give the actions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: rename, replace, and remove of an asset, the row menu, the asset check of a removal, and their focus rules.
- `wishem/agent/tool-server`: the tool `setAssetName`.
- `wishem/agent/guide`: the topic `assets` and the system prompt name `setAssetName` and give the replace steps.

## Impact

- `nodejs/wishem/agent`: `src/tools/schemas.ts`, `src/tools/assets.ts`, `src/mcp.ts`, `README.md`, `guide/assets.md`, `prompt/system.md`, and their tests.
- `nodejs/wishem/workbench-app`: `AssetList`, `AssetHeader`, `EntityInspector`, `ProductPanel`, `RemoveCheck`, `removal.ts`, `assets.ts`, `ProductTool`, a new `tools/replace-image.ts`, the style guide specimens, and a new browser test `tests/asset-actions.guide.spec.ts`.
- `nodejs/wishem/docs`: `milestones/manual-game-creation-r1.md` and `designer-guide.md`.
- No change in `@thrashplay/wishem-core`, the host, or the record format.
