# Tasks

## Task 1: The run-only items and their badge

Read: "Context", D2, D3, "Interfaces", "UI"; spec wishem/workbench/product-panel "The assets section shows the run-only assets during a run" and "A run-only asset cannot be selected" and "No run-only asset with no run mode".

Files: `nodejs/wishem/workbench-app/src/components/assets.ts`, `nodejs/wishem/workbench-app/src/components/assets.test.ts`, `nodejs/wishem/workbench-app/src/components/AssetList.tsx`, `nodejs/wishem/workbench-app/src/components/AssetList.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/AssetSpecimens.tsx`
Interfaces: produces `runOnlyItems` and the field `runOnly` of `AssetItem`

- [ ] 1.1 Add `runOnlyItems` and the field `runOnly`; verify a failing run first, then unit tests for: an asset in both models (no item), an asset in the live model only (one item with `runOnly: true`, in the live order, with the uses of the live model), no live asset (no item), and `assetItems` with no `runOnly`
- [ ] 1.2 Show the badge `Added in run` (variant `info`) and `aria-disabled="true"` for an item with `runOnly`; a click focuses the option and does not call `onSelect`; Enter and Space do not call `onSelect`; verify tests for the badge, a disabled run-only item with both badges, the click, Enter, Space, the arrow keys to the run-only item, and an item with no `runOnly` that is the same as before
- [ ] 1.3 Add the style guide specimens of an asset list with one run-only item, and with a run-only item that is also disabled; verify the axe test of the section passes in light and dark

## Task 2: The run-only assets in the product panel

Read: D4, D5, "Interfaces", "UI", "Risks / Trade-offs", "Architecture and README"; spec wishem/workbench/product-panel "The assets section shows the run-only assets during a run" and "No run-only asset with no run mode" and "The run mark tells that Stop removes a run-only asset".

Files: `nodejs/wishem/workbench-app/src/components/ProductPanel.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.live.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes `runOnlyItems` and `AssetItem.runOnly` (Task 1), and the run mode, the prop `run`, and the run mark of `ProductPanel` and `ProductTool` (#1657); produces the prop `liveAssets` of `ProductPanel`

- [ ] 2.1 Add the prop `liveAssets` to `ProductPanel`: the run-only items after the items of the model with the source `product`, none with the source `workbench`, and the text of D5 in the run mark when `run` has a value and `liveAssets` is not empty; verify a failing run first, then tests for the order and the header count, the source `workbench`, the text with `run` and one run-only item, no text with an empty `liveAssets`, and no text with no `run`
- [ ] 2.2 Give `liveAssets` from `ProductTool` in the run mode only, with `useMemo` on the part `store` of the stage and the saved model; verify tests for `Running` and `Paused` with a live asset that the saved model does not have, `Stopped` with a `down` link that keeps that part `store` (no item), and the source `workbench` (no item)
- [ ] 2.3 Add the style guide specimen of the product panel with the mark `Running` and one run-only item; verify the axe test of the section passes in light and dark
- [ ] 2.4 Add the bullet of "Architecture and README" of the design to `nodejs/wishem/workbench-app/README.md`
