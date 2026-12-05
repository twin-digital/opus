# Tasks

Each implementer of a task with real processes or a browser follows "Tests and fixtures" of the design: limits of at least 3 times the expected time, an own limit for each wait, the sum of the limits less than the test timeout, hold points that are events, no process left on a pass or a failure, and a rewind test whose restored values differ from the current ones. A test of real processes that is written after its code is broken on purpose once, and the report shows the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Report each finding outside the task and do not correct it.

## Task 1: The field type asset-list in core

Read: design.md "Context", D1, D2, D3, "Interfaces" (the parts of `@thrashplay/wishem-core`), "Examples"; spec `wishem/core/model` (each requirement of the delta); spec `wishem/core/store` (each requirement of the delta)

Files: `core`: `src/model.ts`, `src/validate-model.ts`, `src/validate-model.test.ts`, `src/store.ts`, `src/store.test.ts`, `src/store.hub.test.ts`, `README.md`; `nodejs/wishem/docs/glossary.md` ("Field": nine types and the value of `asset-list`; "Relation": an `asset-list` names assets); `nodejs/wishem/docs/concepts.md` ("Relations between entities" and "Assets": the type `asset-list`); `.changeset/955-01-asset-list-core.md`
Interfaces: produces `FieldType` with `'asset-list'`, `FIELD_TYPES` (nine, `asset-list` after `asset`), and the list inputs `add-reference` and `remove-reference` on an `asset-list` field (Tasks 2 to 5 consume them).

- [ ] 1.1 Write the tests of the spec `wishem/core/model` first (each scenario of "A value of an asset-list field is a list of asset IDs", "An asset-list field can require a component type", the changed scenarios of "Definitions are data" and "The keys accept and requires belong to their field types", with the exact messages of D2), show the failing run, then add the type and the validation branch. Verify with `heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-core`.
- [ ] 1.2 Write the two tests of "The time of the validation grows with the size of the model" with the spy of `store.test.ts` ("Counts the elements that array searches scan", bound `size * 10`, `size` 2000), show that the field test fails on `main` code, then build `fieldsById` and `assetsById` (D2, #1227). The messages and the order of the problems do not change (the existing tests pass with no edit).
- [ ] 1.3 Write the store tests first (each scenario of the delta of `wishem/core/store`, also the refusal of an entity ID, the same part for a repeated `add-reference`, `remove-component` of the required type, and the hub tests of "A rewind restores a list of assets": the list `[first, second]` restored from `[second]`, and a replay that gives an equal part), show the failing run, then change `locateList` (a kind for each list type, `isIdList` in place of the cast) and `addReference`.
- [ ] 1.4 Update the `core` README (the field types and the list inputs), the glossary, and `concepts.md`. Add the changeset (minor of `@thrashplay/wishem-core`). Run build, typecheck, lint, and test of `@thrashplay/wishem-core` with `heavy.mjs`. The build fails if a source file of `core` uses a Node.js API.

## Task 2: The generated types and the product changes

Read: design.md "Context", D4, D5; spec `wishem/scripts/script-contract` "The type of an asset-list field in a script is a list of strings"; spec `wishem/renderer-html/view-types` "The member of an asset-list field is a list of strings"; spec `wishem/workbench/construct-manager` "A list of assets waits for its assets and is cleared before a removal"

Files: `scripts`: `src/script-types.ts` and its test; `renderer-react`: `src/view-types.ts` and its test; `construct-manager`: `src/product-changes.ts`, `src/product-changes.test.ts`; `.changeset/955-02-asset-list-consumers.md`
Interfaces: consumes `FieldType` with `'asset-list'` of Task 1.

- [ ] 2.1 Write the tests of the generated types first (a script with `outputs`, a `Refs` member of a requirement item of the type `asset-list`, a view with `Frames`, `Values`, no `ReactNode` import, and the type check that refuses one ID for the list, in the way of the existing test of `steps`), show the failing run, then change `propType` and `valueType`. Verify with `heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-scripts --filter @thrashplay/wishem-renderer-react`.
- [ ] 2.2 Write the tests of `productChanges` first (each scenario of the delta: the add before the `set-field`, the clear before `remove-asset`, the clear before `remove-component`; each list of inputs applied to a real store, which accepts each one), show the failing run, then add the branch of `namedBy`.
- [ ] 2.3 Add one changeset (minor of `@thrashplay/wishem-scripts`, `@thrashplay/wishem-renderer-react`, and `@thrashplay/wishem-construct-manager`). Run build, typecheck, lint, and test of the three packages with `heavy.mjs`.

## Task 3: The agent tools and the guide

Read: design.md "Context", D1 (the table), D6; spec `wishem/agent/tool-server` (each requirement of the delta); spec `wishem/agent/guide` "The topic assets gives the assets and the tools that make them"

Files: `agent`: `src/tools/schemas.ts`, `src/tools/query.ts`, `src/mcp.ts`, `guide/model-contract.md`, `guide/assets.md`, and the tests `src/tools/query.test.ts`, `src/tools/definitions.test.ts`, `src/tools/entities.test.ts` (or `assets.test.ts`), `src/guide-topics.test.ts`, `src/tool-server.test.ts`; `agent/README.md` when it lists the field types; `.changeset/955-03-asset-list-agent.md`
Interfaces: consumes Task 1.

- [ ] 3.1 Write the tests first: `addField` for the target `workbench` with `asset-list` and `requires`; `setField` with two asset IDs; `setField` with an asset of the product for the target `workbench` gives the error of the store and no input; `removeAsset` of an asset in a list gives the error that names the entity and the field; `query` gives `uses: 2` for one list item and one `asset` value; the topic `assets` names `asset-list` and says that each model has `assets`. Show the failing run, then change `query.ts`, the descriptions, and the two guide topics (D6). `guide-topics.test.ts` already checks that `model-contract` names each type of `FIELD_TYPES`.
- [ ] 3.2 Run the guide example test and the check of the code examples of the guide. Add the changeset (minor of `@thrashplay/wishem-agent`). Run build, typecheck, lint, and test of `@thrashplay/wishem-agent` with `heavy.mjs`.

## Task 4: The row of a list of assets in the product panel

Read: design.md "Context", D7, "Interfaces" (the part of `workbench-app`), "UI", "Tests and fixtures" (the Playwright fixture), "The test guide" (steps 7 to 10), "Open work in the same files" (#969); spec `wishem/workbench/product-panel` (each requirement of the delta); spec `wishem/design-system/component-catalog` (each requirement of the delta)

Files: `workbench-app`: `src/components/asset-list-field.ts` and its test (new), `src/components/asset-field.ts`, `src/components/assets.ts` and its test, `src/components/FieldRow.tsx` and its test, `src/components/EntityInspector.tsx` and its test, `src/components/ProductPanel.tsx` and its test, `src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `tests/__screenshots__/components-{light,dark}.png`, `scripts/e2e-server.ts` (mode `--asset-list`, port 4201), `playwright.config.ts`, `src/e2e-server.modes.test.ts`, `.gitignore`, `tests/fixtures/asset-list/model/` (new), `tests/asset-list.guide.spec.ts` (new), `README.md`; `.changeset/955-04-asset-list-panel.md`
Interfaces: consumes Task 1; produces `assetListView`, `AssetOption`, and the props `assets` and `bytesUrl` of `FieldRow`.

- [ ] 4.1 Write the unit tests first: `assetListView` (the order, `requires`, a disabled asset is an option, the hash of the first image), `assetUses` counts list items, `FieldRow` with an `asset-list` field in each state of the UI section (items with thumbnails, empty list, no value, saving, not saved, no change function, an item that is not an option, the accessible names, the focus after `Add` and `Remove`). Show the failing run, then write the code of D7.
- [ ] 4.2 Add the specimens of "The style guide shows the field row of a list of assets" with images of `data:` URLs. Update the screenshots and run the style guide tests (screenshots and axe, light and dark) with `heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app` (Docker).
- [ ] 4.3 Add the e2e mode `--asset-list` and its fixture (D7, "Tests and fixtures"), and write `tests/asset-list.guide.spec.ts` for steps 7 to 10 of the test guide, with an own limit for each wait. Break the code once (for example, send `add-reference` to `product`), show the failing run, and restore it.
- [ ] 4.4 Update the README of `workbench-app` (the row of a list of assets and the mode). Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 5: The assets of the workbench model, the docs, and the entity diagram

Read: design.md "Context", D8, "Data Model", "Failure Modes", "Tests and fixtures", "The test guide" (steps 1 to 6), "Open work in the same files" (#1183, #1213); spec `wishem/host-nodejs/byte-storage` "The model of the workbench keeps its assets and their bytes"; spec `wishem/architecture/diagrams` "The entity diagram of the model folder"

Files: `workbench-app`: `src/start.workbench-assets.guide.test.ts` (new); `host-nodejs/README.md` (the store `store` keeps assets like the product); `nodejs/wishem/docs/glossary.md` ("Asset": each model has assets, and the agent adds them with `putImage` and `addAsset`; "Asset file" and "Hidden store": the model folder of the workbench too); `nodejs/wishem/docs/concepts.md` ("Assets": the assets of each model); `nodejs/wishem/docs/architecture/render.mjs` (`entitiesModelFolder`: the mark "zero or more" at `Asset` of "Uses" and the text), `docs/architecture/entities-model-folder-{light,dark}.svg`, `docs/architecture/README.md`; `.changeset/955-05-workbench-assets.md`
Interfaces: consumes Tasks 1 and 3 (the tools with the target `workbench` and the type `asset-list`).

- [ ] 5.1 Write `start.workbench-assets.guide.test.ts` for steps 1 to 6 of the test guide (one `it` for each step or for each pair of steps, the limits of the guide, each wait for a file on the `onAssetWrite` call whose paths hold that file (#1183), and the close of the workbench in `afterEach`). Run it with Node.js 26. Steps 1 and 6 need no new code: break the storage on purpose once (for example, give the store `store` no byte index in a local edit), show the failing run, and restore it.
- [ ] 5.2 Change the entity diagram in `render.mjs`, run `node nodejs/wishem/docs/architecture/render.mjs`, look at the rendered image of each theme by the `diagrams` skill, and run `node nodejs/wishem/docs/architecture/render.mjs --check`. Update the architecture README text of the entity diagram (each model folder holds its own assets).
- [ ] 5.3 Update `host-nodejs/README.md`, the glossary, and `concepts.md`. Add the changeset (patch of `@thrashplay/wishem-host-nodejs`, and patch of `@thrashplay/wishem-workbench-app` for the new test). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem-docs-check` with `heavy.mjs`.

## Workflow follow-up

- The final review does the full test guide on the branch, runs `build typecheck test` with the filter `...@thrashplay/wishem-core`, and `test:ui` of `workbench-app`.
- Break-test `core` (each other Wishem package depends on it) before the final review.
- Archive the change, and close #1227 with the pull request.
