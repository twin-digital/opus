# Tasks

Each implementer follows "Tests and fixtures" of the design. For a test with real processes or a browser: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and no process stays after a pass or a failure. No test sends an event during a start; a test that does so uses a hold point (an option or an environment variable that only the test sets), not a delay or a poll. Each restored value differs from the current one. Run each new or changed test with real processes or a browser 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`), and report each result line. A test of real processes or of a browser that is written after its code is broken on purpose once, and the report shows the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- <spec file or option>`; add `--update-snapshots` to write baselines. Use no port from 4771 to 4773 and no port of `docs/flow/ports.md`. Report each finding outside the task and do not correct it.

## Task 1: The large thumbnail

Read: design.md "Context", D3, "Interfaces", "UI", "Package Impact", "Tests and fixtures"; spec `wishem/design-system/component-catalog` ("The large thumbnail", "The style guide shows the asset selection and the asset inspector")

Files: `ui`: `src/components/Thumbnail.tsx`, `src/components/Thumbnail.test.tsx`, `README.md` (the prop `size`, if the README lists the props of `Thumbnail`); `workbench-app`: `src/style-guide/sections/components/AssetSpecimens.tsx` (the specimens "Thumbnail, large" in each state), `tests/style-guide.spec.ts` (the specimen names, if the test lists them), the baselines `tests/__screenshots__/components-assets-*.png`; `.changeset/1905-01-ui-large-thumbnail.md`
Interfaces: produces `ThumbnailProps.size` (`'small' | 'large'`). Task 3 uses `size='large'`.

- [ ] 1.1 Write the tests of `Thumbnail` with `size='large'` in each state and of the default size first, show the failing run, then add the prop. Verify with `heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-ui`.
- [ ] 1.2 Add the specimens "Thumbnail, large" (loading with `initial='held'`, shown, `no image`, `not shown`) to the group `assets` of the style guide. Run `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide --update-snapshots`, then the same with no `--update-snapshots`. Report that only the baselines of the group `assets` changed.
- [ ] 1.3 Add the changeset (minor of `@thrashplay/wishem-ui`). Run build, typecheck, and lint of `@thrashplay/wishem-ui` with `heavy.mjs`.

## Task 2: The asset list is a listbox

Read: design.md "Context", D1, D2, "Interfaces", "UI", "Tests and fixtures", "Risks / Trade-offs"; spec `wishem/design-system/component-catalog` ("The asset list", "The selected asset item", "The long asset list with a keyboard and a screen reader", "The asset list with a keyboard", "The style guide shows the asset selection and the asset inspector"); spec `wishem/workbench/product-panel` ("A click on an asset selects it", "The focus when the button of the assets section goes away")

Files: `workbench-app`: `src/components/AssetList.tsx`, `src/components/AssetList.test.tsx`, `src/style-guide/sections/components/AssetSpecimens.tsx` ("Asset list, selected", "Asset list, selected, focus"), `tests/style-guide.spec.ts`, each existing test that finds an asset item by `listitem` (list them in the report), and the baselines of the groups `assets`, `product`, and `long-lists`; `.changeset/1905-02-asset-list-listbox.md`
Interfaces: produces `AssetListProps.selected` and `AssetListProps.onSelect`. Task 4 gives them from `ProductPanel`.

- [ ] 2.1 Write the unit tests of `AssetList.test.tsx` of "Tests and fixtures" first (roles, `aria-selected`, the tab stop rule, each key, the ends, a click, no select on a move, no `onSelect`, the focus after the focused option goes away), show the failing run, then change `AssetList.tsx` (D1, D2). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/AssetList.test.tsx`.
- [ ] 2.2 Add the specimens "Asset list, selected" (the second of three assets selected) and "Asset list, selected, focus" (the second selected, the third with `Forced state='focus'`). Run the project `style-guide` with `--update-snapshots`, then with no update. Report each changed baseline and why.
- [ ] 2.3 Run the existing browser tests of the assets section that find an item: `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/asset-list.guide.spec.ts` and the same for `tests/assets-section.limit.guide.spec.ts` and `tests/asset-list.limit.guide.spec.ts`. Update each locator that the listbox changes, run each changed spec 5 times (3 plain, 2 under load), and report each result line.
- [ ] 2.4 Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "An asset of the assets section can be selected with the mouse and the keyboard"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 3: The inspector of an asset

Read: design.md "Context", D3, D4, "Interfaces", "UI", "Tests and fixtures"; spec `wishem/design-system/component-catalog` ("The inspector", "The header of the asset inspector", "The style guide shows the asset selection and the asset inspector"); spec `wishem/workbench/product-panel` ("The inspector shows the selected entity", "The inspector shows the selected asset", "The header of the asset inspector", "A change in the inspector of an asset")

Files: `workbench-app`: `src/components/assets.ts` (`byteEntryOf`, `headerFacts`), `src/components/assets.test.ts`, `src/components/AssetHeader.tsx` (new), `src/components/AssetHeader.test.tsx` (new), `src/components/EntityInspector.tsx`, `src/components/EntityInspector.test.tsx`, `src/style-guide/sections/components/AssetSpecimens.tsx` ("Inspector, an asset", "Inspector, an asset, no image"), `tests/style-guide.spec.ts` (names, axe, the narrow check of "Inspector, an asset"), each file with the text `Select an entity to change it.` in "Tests and fixtures" (not the milestone documents), and the baselines of the groups `assets` and `product`; `.changeset/1905-03-asset-inspector.md`
Interfaces: consumes `ThumbnailProps.size` (Task 1). Produces `byteEntryOf`, `headerFacts`, `AssetHeader`, `AssetHeaderProps`, and `EntityInspectorProps.asset`. Task 4 uses them.

- [ ] 3.1 Write the tests of `byteEntryOf` and `headerFacts` (each case of D4 and D6) first, show the failing run, then write them in `assets.ts`.
- [ ] 3.2 Write the tests of `AssetHeader` and of `EntityInspector` with `asset` (the heading, the full ID, the header, `Asset enabled` and its saving and not-saved states, the groups, no callouts) and of the new zero state text first, show the failing run, then write `AssetHeader.tsx` and change `EntityInspector.tsx`. Change each other file with the old zero state text. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/EntityInspector.test.tsx` and the same for each changed unit test file.
- [ ] 3.3 Add the specimens "Inspector, an asset" (a PNG of 2 by 2 pixels from a `data:` URL, one use, two fields) and "Inspector, an asset, no image". Run the project `style-guide` with `--update-snapshots`, then with no update, also at the width of 390 pixels that the spec names. Report each changed baseline.
- [ ] 3.4 Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "The inspector shows an asset with its picture, media type, size, and uses"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: One selection in the product panel

Read: design.md "Context", D5, D6, "Interfaces", "Data Model", "The flow", "Failure Modes", "UI", "Tests and fixtures", "Open work in the same files"; spec `wishem/workbench/product-panel` (all)

Files: `workbench-app`: `src/components/ProductPanel.tsx`, `src/components/ProductPanel.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.test.tsx`, `src/tools/ProductTool.assets.test.tsx`, `src/tools/use-byte-entry.ts` (new), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` ("Product panel, asset selected"), `tests/style-guide.spec.ts`, the baselines of the group `product`, `README.md` ("The product panel": the selection of an asset, the asset inspector, the reads of `bytes` and `product-bytes` for the header, the Tab order of the assets section); `nodejs/wishem/docs/designer-guide.md` (one line in "What you see" or "Add images to your product": select an asset to see and change it); `.changeset/1905-04-panel-selection.md`
Interfaces: consumes Task 2 (`selected`, `onSelect` of `AssetList`) and Task 3 (`byteEntryOf`, `AssetHeaderProps`, `EntityInspectorProps.asset`). Produces `PanelSelection`, `ProductPanelProps.selectedAsset`, `onSelectAsset`, `assetEntry`, `ProductChange` `set-asset-enabled`, and `useByteEntry`. Task 5 tests them in a browser.

- [ ] 4.1 Write the tests of `ProductPanel.test.tsx` of "Tests and fixtures" first (the inspected asset, the key, the label with paths, `set-asset-enabled`, a `set-field` of an asset component), show the failing run, then change `ProductPanel.tsx`.
- [ ] 4.2 Write the tests of `ProductTool.test.tsx` and `ProductTool.assets.test.tsx` first (one selection owner both ways, `onSelection` `[]` for an asset, the select `Model` clears it, a removal clears it and moves the focus to the asset list, a late `product-bytes/add` fills the header, an add of a different hash keeps it, `store/set-asset-enabled` for the workbench). For the removal test, the removed asset differs from each other asset of the model. Show the failing run, then change `ProductTool.tsx` and write `use-byte-entry.ts`. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/tools/ProductTool.test.tsx` and the same for `ProductTool.assets.test.tsx`.
- [ ] 4.3 Add the specimen "Product panel, asset selected". Run the project `style-guide` with `--update-snapshots`, then with no update. Report each changed baseline.
- [ ] 4.4 Update the README and the designer guide. Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "The product panel holds one selection: an entity or an asset"). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`, in parts of less than 150 seconds.

## Task 5: The test guide in the browser

Read: design.md D5, D7, "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/workbench/product-panel` ("The assets section shows each asset of the model", "A click on an asset selects it", "One selection in the product panel", "The selection of an asset follows the model", "The inspector shows the selected asset", "The header of the asset inspector", "A change in the inspector of an asset")

Files: `workbench-app`: `tests/asset-select.guide.spec.ts` (new), `tests/fixtures/import/drop/hero.png` (new, a copy of `tests/fixtures/import/product/assets/ring.png`), `tests/e2e-urls.ts` (the name `asset-select`), `playwright.config.ts` (the project `asset-select`), `README.md` (one line: the browser test of the selection of an asset is in the project `asset-select`); the changeset of Task 4 covers this task
Interfaces: consumes the panel of Task 4 and the server mode `--asset-list` of `scripts/e2e-server.ts`.

- [ ] 5.1 Copy the fixture `hero.png`. Add the name and the project (D7). Write `tests/asset-select.guide.spec.ts` with steps 1 to 8 of "The test guide": its own server on the port of `e2eUrl('asset-select')`, SIGTERM and a kill of the process group in a `finally`, a limit for each wait, and `test.setTimeout` as the sum of the limits plus 20 % in a comment. Read the record with the helpers of `tests/read-live.ts` or `tests/test-link.ts` for step 5.
- [ ] 5.2 Break the code once on purpose (for example Enter does not call `onSelect`), run `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=asset-select`, and keep the failing line for the report. Restore the code.
- [ ] 5.3 Run the project `asset-select` 5 times (3 plain, 2 with `under-load.mjs`), and report each result line. When a step of the guide gives a different real result, correct the text of "The test guide" only when the guide text is wrong, and report it.
- [ ] 5.4 Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Workflow follow-up

- The gate runner writes the changeset of the dependents (`agent`, `docs-check`, `workbench-archive`, and each other dependent that `review-gate.mjs` names), checks the boxes, and does the test guide.
- Archive the change after the final review. Before the archive, read the main specs `wishem/workbench/product-panel` and `wishem/design-system/component-catalog` again, and merge the MODIFIED requirements with each change that archived first (#1650, #1657).
- Report as a follow-up issue: an asset in the selection of a wish (the agent guide names only entities).
