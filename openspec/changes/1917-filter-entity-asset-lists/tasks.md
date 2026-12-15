# Tasks

Each implementer follows "Tests and fixtures" of the design. Write each test first and show its failing run before the code. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- <spec file or option>`; add `--update-snapshots` to write baselines. For a browser test: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and no process stays after a pass or a failure. Run each new or changed browser test 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`), and report each result line. Use no port from 4771 to 4773 and no port of `docs/flow/ports.md`. Report each finding outside the task and do not correct it. Start Task 3 only after #713 merges into `main`; merge `main` into the branch first.

## Task 1: The match function

Read: design.md "Context", D1, "Interfaces", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The entity list has a filter box", "The asset list has a filter box")

Files: `workbench-app`: `src/components/list-filter.ts` (new), `src/components/list-filter.test.ts` (new); `.changeset/1917-01-match-function.md`
Interfaces: produces `matchesFilter`, `entityTerms`, `assetTerms`. Tasks 3 and 4 use them.

- [x] 1.1 Write `list-filter.test.ts` (each case of "Tests and fixtures" for `list-filter.test.ts`) first, show the failing run, then write `list-filter.ts`. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/list-filter.test.ts`.
- [x] 1.2 Add the changeset (patch of `@thrashplay/wishem-workbench-app`: "Add the match function of the list filters"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 2: The filter box

Read: design.md "Context", D2, "Interfaces", "UI", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The product panel has a filter box for each list", "The filter text clears")

Files: `workbench-app`: `src/components/ListFilter.tsx` (new), `src/components/ListFilter.test.tsx` (new), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` ("List filter, empty", "List filter, text"), `tests/style-guide.spec.ts` (the specimen names, if the test lists them), the baselines `tests/__screenshots__/components-product-*.png`, `README.md` (a new entry for `ListFilter` next to `EntityList`)
Interfaces: produces `ListFilter` and `ListFilterProps`. Tasks 3 and 4 use them.

- [x] 2.1 Write `ListFilter.test.tsx` (each case of "Tests and fixtures" for `ListFilter.test.tsx`) first, show the failing run, then write `ListFilter.tsx`. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/ListFilter.test.tsx`.
- [x] 2.2 Add the specimens "List filter, empty" and "List filter, text" (with `Forced state='focus'` on the box of the second). Run `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide --update-snapshots`, then the same with no `--update-snapshots`. Report each changed baseline.
- [x] 2.3 Add the `README.md` entry. Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`. No changeset: Task 3 names the user-facing change.

## Task 3: The filter of the entity list

Read: design.md "Context", D1, D3, "Interfaces", "UI", "Tests and fixtures", "Other work"; spec `wishem/workbench/product-panel` ("The entity list has a filter box", "The filter shows its count", "The filter has a message when no row matches", "The filter text clears", "The filter keeps the selected entity", "The list shows each entity of the product"); spec `wishem/design-system/component-catalog` ("The style guide shows the lists with a filter")

Files: `workbench-app`: `src/components/EntityList.tsx`, `src/components/EntityList.test.tsx`, `src/components/ProductPanel.tsx` (the terms, `key={source}`), `src/components/ProductPanel.test.tsx`, `src/style-guide/sections/components/ProductPanelSpecimens.tsx` ("Entity list, filter", "Entity list, filter, no match"), `tests/style-guide.spec.ts`, the baselines of the group `product` and `tests/__screenshots__/product-*.png`, `README.md` (`EntityList`: `filterRef`, `initialFilter`, the filter); `.changeset/1917-02-entity-filter.md`
Interfaces: consumes `matchesFilter`, `entityTerms` (Task 1) and `ListFilter` (Task 2). Produces `EntityListItem.terms`, `EntityListProps.filterRef`, and `EntityListProps.initialFilter`. Task 5 uses `filterRef`.

- [x] 3.1 Write the new cases of `EntityList.test.tsx` and `ProductPanel.test.tsx` of "Tests and fixtures" (not Ctrl+F) first, show the failing run, then change `EntityList.tsx` and `ProductPanel.tsx` (D3). Keep each control of #713 in the title row. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/EntityList.test.tsx src/components/ProductPanel.test.tsx`.
- [x] 3.2 Add the specimens "Entity list, filter" (6 items, text `coin`, 3 matches, the selected item hidden) and "Entity list, filter, no match". Run the project `style-guide` with `--update-snapshots`, then with no update. Run `--project=product` with `--update-snapshots`, then with no update. Report each changed baseline and why.
- [x] 3.3 Update `README.md`. Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "The entity list of the product panel has a filter box"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The filter of the asset list

Read: design.md "Context", D1, D4, "Interfaces", "UI", "Tests and fixtures", "Other work"; spec `wishem/workbench/product-panel` ("The asset list has a filter box", "The filter shows its count", "The filter has a message when no row matches", "The filter text clears", "A filter of the assets shows each matched asset", "The assets section shows each asset of the model", "The assets section shows its last assets"); spec `wishem/design-system/component-catalog` ("The style guide shows the lists with a filter")

Files: `workbench-app`: `src/components/AssetList.tsx`, `src/components/AssetList.test.tsx`, `src/components/assets.ts` (`AssetItem.terms`, filled in `assetItems`), `src/components/assets.test.ts`, `src/style-guide/sections/components/AssetSpecimens.tsx` ("Asset list, filter", "Asset list, filter, no match"), `tests/style-guide.spec.ts`, the baselines of the groups `assets` and `product`, `README.md` (`AssetList`: `initialFilter`, the filter); `.changeset/1917-03-asset-filter.md`
Interfaces: consumes `matchesFilter`, `assetTerms` (Task 1) and `ListFilter` (Task 2). Produces `AssetItem.terms` and `AssetListProps.initialFilter`.

- [x] 4.1 Write the new cases of `AssetList.test.tsx` and `assets.test.ts` of "Tests and fixtures" first, show the failing run, then change `AssetList.tsx` and `assets.ts` (D4). When #1905 is on `main`, filter the options of its listbox (design "Other work"). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/AssetList.test.tsx src/components/assets.test.ts`.
- [x] 4.2 Run the existing browser tests of the assets section: `tests/asset-list.guide.spec.ts`, `tests/asset-list.limit.guide.spec.ts`, and `tests/assets-section.limit.guide.spec.ts`, one file for each run. Run `--project=product` once with no update (the sample has no asset, so no baseline changes). Report each result line.
- [x] 4.3 Add the specimens "Asset list, filter" (a match on a file name with its extension) and "Asset list, filter, no match". Run the project `style-guide` with `--update-snapshots`, then with no update. Report each changed baseline.
- [x] 4.4 Update `README.md`. Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "The asset list of the product panel has a filter box"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 5: Ctrl+F goes to the entity filter

Read: design.md D3, D5, "Tests and fixtures"; spec `wishem/workbench/product-panel` ("Ctrl+F in the product panel goes to the entity filter")

Files: `workbench-app`: `src/components/ProductPanel.tsx`, `src/components/ProductPanel.test.tsx`, `README.md` (`ProductPanel`: Ctrl+F); `.changeset/1917-02-entity-filter.md` (add one line)
Interfaces: consumes `EntityListProps.filterRef` (Task 3).

- [x] 5.1 Write the Ctrl+F cases of `ProductPanel.test.tsx` of "Tests and fixtures" first, show the failing run, then add the handler of D5. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/ProductPanel.test.tsx`.
- [x] 5.2 Update `README.md` and the changeset of Task 3. Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 6: The test guide and its browser test

Read: design.md "The test guide", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The entity list has a filter box", "The asset list has a filter box", "The filter keeps the selected entity", "Ctrl+F in the product panel goes to the entity filter")

Files: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, `workbench-app`: `tests/list-filter.guide.spec.ts` (new), its fixture `tests/fixtures/list-filter/model` (new: 30 entities and assets with paths), `playwright.config.ts` (only if a new project or port is needed)
Interfaces: consumes the work of Tasks 3, 4, and 5.

- [x] 6.1 Write the section of "The test guide" in the milestone test guide. Each step names its result.
- [x] 6.2 Write `tests/list-filter.guide.spec.ts`, which follows each step of the section on its own server, as `tests/asset-list.guide.spec.ts`. Break the code on purpose once (for example, `matchesFilter` returns `true`), show the failing run, and restore the code. Run it 5 times (3 plain, 2 under load), and report each result line.
