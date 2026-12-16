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

- [ ] 2.1 Add the prop `liveAssets` to `ProductPanel`: the run-only items after the items of the model with the source `product`, none with the source `workbench`, and the text of D5 in the run mark when `run` has a value and `liveAssets` is not empty; verify a failing run first, then tests for the order and the header count, the long list (8 saved assets and one run-only asset: the assets 2 to 8 and the run-only item, `8 of 9 shown`, `Show all 9`), the source `workbench`, the text with `run` and one run-only item, no text with an empty `liveAssets`, and no text with no `run`
- [ ] 2.2 Give `liveAssets` from `ProductTool` in the run mode only, with `useMemo` on the part `store` of the stage and the saved model; verify tests for `Running` and `Paused` with a live asset that the saved model does not have, `Stopped` with a `down` link that keeps that part `store` (no item), the source `workbench` (no item), and Stop while the run-only option has the focus (the focus goes to the option of the Tab order)
- [ ] 2.3 Add the style guide specimen of the product panel with the mark `Running` and one run-only item; verify the axe test of the section passes in light and dark
- [ ] 2.4 Add the bullet of "Architecture and README" of the design to `nodejs/wishem/workbench-app/README.md`

## Task 3: The guide test and the test guide

Read: "The test guide", D3, D4, D5; spec wishem/workbench/product-panel (all)

Files: fixture `nodejs/wishem/workbench-app/tests/fixtures/run-asset/` (model, script `Maker.ts` with its `.script.json` and `.script.gen.ts`, view `Maker.tsx` and `.view.json`, after the pattern of `tests/fixtures/task-assets`), new `nodejs/wishem/workbench-app/tests/run-assets.guide.spec.ts`, `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`
Interfaces: consumes the page of Tasks 1 and 2 and the run mode of #1657

- [ ] 3.1 Add the fixture and the guide test of steps 1 to 6, after the pattern of `tests/run.guide.spec.ts` (its own product folder copied from the fixture, `afterEach` stops `play` also after a failure). Test-first: write the spec before 3.2 is checked; verify a failing run first by removing the `liveAssets` prop of `ProductTool` (Task 2.2) on purpose, show the failure, then restore it and show the pass. Check axe with no violation while the badge shows. Margin rule: each limit at least 3 times the expected time, each wait its own limit below the test timeout (`test.setTimeout(120_000)`), no process left on pass or fail. No hold point (no signal during a start). Restored values: step 5 checks that `Glow` was in the live view before Stop. Five runs: 3 plain and 2 with under-load.mjs, from the worktree root: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui tests/run-assets.guide.spec.ts` and `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui tests/run-assets.guide.spec.ts`; the report gives the 5 result lines
- [ ] 3.2 Add the section of the test guide from "The test guide" of the design to the milestone file; verify each step against the running workbench once
