# Tasks

## Task 1: The pixel view component and its specimens

Read: design.md "Context", D4, D5, D6, D7, D8, D9, "UI", "Interfaces", "Rules of the tests"; spec `wishem/workbench/product-panel` "The zoom of the pixel view", "The numbers and the lines of the pixel view", "The states of the pixel view"; spec `wishem/design-system/component-catalog` "The pixel view", "The style guide shows the pixel view"

Files: `nodejs/wishem/workbench-app/src/components/pixel-view.ts`, `src/components/pixel-view.test.ts`, `src/components/PixelView.tsx`, `src/components/PixelView.test.tsx`, `src/style-guide/sections/components/AssetSpecimens.tsx`, the specimen test of `AssetSpecimens.tsx` (new `AssetSpecimens.test.tsx` in the form of `ProductPanelSpecimens.test.tsx`), `tests/style-guide.spec.ts`; `.changeset/2284-01-pixel-view.md`
Interfaces: produces `PIXEL_VIEW_LIMIT`, `pixelZoom`, `labelStep`, `pixelLabels`, `PixelView`, `PixelViewProps` (design.md "Interfaces")

- [ ] 1.1 Write `pixel-view.test.ts` for each zoom and label value of the spec scenarios and the edges of "Rules of the tests". Show the failing run. Implement `pixel-view.ts`. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/pixel-view.test.ts`.
- [ ] 1.2 Write `PixelView.test.tsx` (fixed `areaWidth`): the label and the size text, the numbers and the count of lines for 2 × 2, 3 × 1, and 48 × 48, the texts `no image`, `not shown` (an `img` error), `size unknown`, and the limit text with no `img`, and a new `hash` and `entry` that change the grid in the same root element. Show the failing run. Implement `PixelView.tsx` per D7, D9, and "UI" (roles only, no color value; the scroll `region` of D4). Verify with the same command for `src/components/PixelView.test.tsx`.
- [ ] 1.3 Add the seven specimens of "UI" to `AssetSpecimens.tsx`, with `data:` URLs for a 48 × 48 and a 2 × 2 PNG. Add the specimen test (each specimen shows its text or its numbers). Add to `tests/style-guide.spec.ts` a test at a viewport of 390 pixels: "Pixel view, narrow" (test ID `pixel-view-narrow`) shows the column numbers `0` and `47` and needs no horizontal scroll, and the document has no horizontal scroll. Verify the specimen test with vitest, and the style guide axe tests of `components-assets` in a UI test run when the brief of the run gives one. Only CI compares screenshots: take the baselines from the CI run of the pull request.
- [ ] 1.4 Add `.changeset/2284-01-pixel-view.md` (`@thrashplay/wishem-workbench-app` minor: the inspector of an asset shows a pixel view with numbered columns and rows). Run Prettier on the changed files. Run lint and typecheck with the filter `@thrashplay/wishem-workbench-app` in a slot.

## Task 2: The pixel view in the inspector, the browser test, and the designer guide

Read: design.md D1, D2, D3, D8, "Interfaces", "Examples", "Rules of the tests", "The test guide", "Package Impact"; spec `wishem/workbench/product-panel` "The inspector of an asset shows a pixel view", "The pixel view follows the hash of the asset"

Files: `nodejs/wishem/workbench-app/src/components/EntityInspector.tsx`, `src/components/EntityInspector.test.tsx`, `tests/pixel-view.guide.spec.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `tests/fixtures/pixel-view/dot-8.png`, `tests/fixtures/pixel-view/grid-48.png`, `tests/fixtures/pixel-view/wide-80.png`; `nodejs/wishem/docs/designer-guide.md`; `.changeset/2284-02-dependents.md`
Interfaces: consumes `PixelView` (Task 1)

- [ ] 2.1 Write a component test: the inspector of an asset has the pixel view between the header and the check box `Asset enabled`, a new `asset.hash` and `asset.entry` change its size text, and the inspector of an entity has no pixel view. Show the failing run. Draw `<PixelView>` directly after `<AssetHeader {...asset} />` in `EntityInspector.tsx`; do not change `AssetHeader.tsx`. Verify with vitest in a slot, with the filter of the package.
- [ ] 2.2 Make the three PNG fixtures of "The test guide" (exact sizes and colors) with a one-off Node.js script, and commit only the PNG files. Verify the sizes by the IHDR bytes.
- [ ] 2.3 Write `tests/pixel-view.guide.spec.ts` for steps 1 to 6 of the test guide, in the form of `tests/asset-select.guide.spec.ts` (own server with `--asset-list`, `productFolder`, the reload flag, `endServer`, `runEach`). Add the port name `pixel-view` to `tests/e2e-urls.ts` and the project `pixel-view` to `playwright.config.ts`. In step 2, check the red square by the bounding boxes of the numbers `5` (column) and `7` (row). Show the failing run with the pixel view removed from `EntityInspector.tsx`, then restore it. Run the spec 5 times (3 plain, 2 with `under-load.mjs`) with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/pixel-view.guide.spec.ts` when the brief gives a UI test run. Report the result line of each run.
- [ ] 2.4 In `docs/designer-guide.md`, after the paragraph that starts `Select an asset in the assets section`, add a short paragraph in STE: the pixel view below the header draws each pixel with its column and row number, from 0, the same as `x` and `y`; images up to 64 × 64 pixels. Verify that the docs check of `@thrashplay/wishem-docs-check` passes in a slot.
- [ ] 2.5 Add `.changeset/2284-02-dependents.md` with a patch for each dependent of `@thrashplay/wishem-workbench-app` that `review-gate.mjs` names. Run Prettier on the changed files. Run lint, typecheck, and test with the filter `@thrashplay/wishem-workbench-app` in a slot.

## Workflow follow-up

- Archive the change after the final review, so the deltas go into `openspec/specs/wishem/workbench/product-panel/spec.md` and `openspec/specs/wishem/design-system/component-catalog/spec.md`.
- Report option C (a guide rule for the preview of an image in an agent-made tool panel) as a possible follow-up issue.
