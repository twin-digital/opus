# Tasks

Each implementer of a task with real processes or a browser follows "Tests and fixtures" of the design: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, no process is left on a pass or a failure, a rewind targets the sequence number BEFORE the input to undo, and each restored value differs from the current one. No test sends an event during a start; a test that does so uses a hold point (an option or an environment variable that only the test sets), not a delay or a poll. Run each new or changed test with real processes or a browser 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`) and report each result line. A test of real processes that is written after its code is broken on purpose once, and the report shows the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Use no port from 4771 to 4773. Report each finding outside the task and do not correct it.

## Task 1: The part of the asset files in core

Read: design.md "Context", D3, "Interfaces", "Data Model", "Package Impact", "Tests and fixtures"; spec `wishem/host-nodejs/byte-storage` ("Only the storage subsystem writes the part of the asset files")

Files: `core`: `src/asset-files-part.ts` (new), `src/asset-files-part.test.ts` (new), `src/index.ts`, `src/index.test.ts` (the exports), `README.md` (the part, next to "The byte index"); `.changeset/1434-01-core-asset-files-part.md`
Interfaces: produces `ASSET_FILES_ID`, `PRODUCT_ASSET_FILES_ID`, `AssetFilesPart`, `SetAssetFilesPayload`, `setAssetFilesType`, `createAssetFilesPart`, `assetFilesInputs`, `assetFilesProblems`, `readAssetFilesPart` (Tasks 2 and 3 use them).

- [x] 1.1 Write the tests of "Tests and fixtures" (`core`) first, show the failing run, then write `asset-files-part.ts` and the exports. Verify with `heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-core`.
- [x] 1.2 Update `core/README.md`. Add the changeset (minor of `@thrashplay/wishem-core`). Run build, typecheck, and lint of `@thrashplay/wishem-core` with `heavy.mjs`.

## Task 2: The storage subsystem publishes the paths

Read: design.md "Context", D3, D4, D5, D6, D9, "Interfaces", "The flow", "Failure Modes", "Package Impact", "Tests and fixtures", "Open work in the same files", "Risks / Trade-offs"; spec `wishem/host-nodejs/byte-storage` (all); spec `wishem/host-nodejs/server` ("startConstruct can wrap the store")

Files: `host-nodejs`: `src/asset-files.ts` (`groupPaths`, `firstAssetPaths`), `src/asset-files.test.ts`, `src/model-folder-storage.ts` (option `assetFilesPart`, the `set` at the end of a write job), `src/start-construct.ts` (the parts, the order, `refusedInputs`), `src/start-construct.asset-files.test.ts` (new), `src/index.ts` (re-export of the IDs), each existing test of `host-nodejs` that lists the parts in order or counts the inputs after an asset change, `README.md` (D9); `workbench-app`: `src/test/replay-record.ts`; `nodejs/wishem/docs/architecture/README.md` and `render.mjs`, and the SVG files of the component diagram of the workbench process (D9); `.changeset/1434-02-host-asset-files-parts.md`
Interfaces: consumes Task 1. Produces the parts `asset-files` and `product-asset-files` in the joined state of the workbench construct (Tasks 3 and 4 read them).

- [x] 2.1 Write the unit tests of `groupPaths` and `firstAssetPaths` first, show the failing run, then write them.
- [x] 2.2 Write `start-construct.asset-files.test.ts` (each case of "Tests and fixtures" for `host-nodejs`) first, show the failing run, then change `model-folder-storage.ts` and `start-construct.ts`. Run the new file 5 times (3 plain, 2 under load) and report each result line. Then run all tests of `host-nodejs` and update each test that lists the parts or counts the inputs; list them in the report.
- [x] 2.3 Add the two parts to `src/test/replay-record.ts` of `workbench-app` when `record.start.state` holds them.
- [x] 2.4 Update `host-nodejs/README.md`, the architecture document, and `render.mjs`. Render the diagrams, look at the changed component diagram in each theme (the `diagrams` skill), and run `node nodejs/wishem/docs/architecture/render.mjs --check`.
- [x] 2.5 Add the changeset (minor of `@thrashplay/wishem-host-nodejs`). Run build, typecheck, lint, and test with the filter `...@thrashplay/wishem-host-nodejs` with `heavy.mjs`.

## Task 3: The name rule in the product panel

Read: design.md "Context", D1, D2, D7, D9, "Interfaces", "UI", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/product-panel` (all); spec `wishem/design-system/component-catalog` (all)

Files: `workbench-app`: `src/components/entity-name.ts`, `src/components/assets.ts`, `src/components/asset-field.ts`, `src/components/asset-list-field.ts`, `src/components/component-field.ts`, `src/components/ProductPanel.tsx`, `src/tools/ProductTool.tsx`, and the unit tests of each (`entity-name.test.ts`, `assets.test.ts`, `asset-field.test.ts`, `asset-list-field.test.ts`, `component-field.test.ts`, `ProductPanel.test.tsx`, `ProductTool.test.tsx`, `ProductTool.assets.test.tsx`), `src/start.workbench-assets.guide.test.ts`, `README.md` ("The product panel"); `nodejs/wishem/docs/designer-guide.md`; `.changeset/1434-03-panel-names.md`
Interfaces: consumes `readAssetFilesPart` and the IDs of Task 1, and the parts of Task 2. Produces the texts of the spec (Task 4 checks them in a browser).

- [x] 3.1 Write the unit tests of D1 and D2 and of each scenario of the ADDED requirements of the spec `wishem/workbench/product-panel` that a unit test can show first, show the failing run, then change `entity-name.ts` and `assets.ts`.
- [x] 3.2 Write the tests of the field views, `ProductPanel`, and `ProductTool` first, show the failing run, then change the files of D7. Update `start.workbench-assets.guide.test.ts`, run it 5 times (3 plain, 2 under load), and report each result line.
- [x] 3.3 Check the style guide specimens: run `heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app -- --project=style-guide`. The owner text of a component option changes the screenshot baselines of the section `components-product`. Update these baselines and report that no other screenshot changed.
- [x] 3.4 Update the README and the designer guide (D9). Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The test guide in the browser

Read: design.md D8, "Tests and fixtures", "The test guide", "Package Impact", "Risks / Trade-offs"; spec `wishem/workbench/product-panel` ("The name field of an entity and of an asset", "The name of an entity and the text of an asset", "The label of an asset", "The places that show the name of an entity", "The places that show the label or the text of an asset", "The Remove buttons and the labels of component types")

Files: `workbench-app`: `scripts/e2e-server.ts` (mode `--names`, option `--names-root`, the comment block), `tests/fixtures/names/` (new, D8), `tests/e2e-urls.ts`, `playwright.config.ts`, `tests/names.guide.spec.ts` (new), `tests/asset-list.guide.spec.ts`, `tests/image-list.guide.spec.ts`, `tests/refs.guide.spec.ts`, `README.md` (the project `names`); `.changeset/1434-04-dependents.md`
Interfaces: consumes Tasks 2 and 3.

- [x] 4.1 Add the fixture and the mode `--names` (D8). Start it once by hand with a `mktemp -d` root and check step 1 of the test guide.
- [x] 4.2 Write `names.guide.spec.ts` for steps 1 to 8 of the test guide, with its own server start and stop as in `tests/tasks-support.ts`. Add the project `names` and the server name. Run the project 5 times (3 plain, 2 under load) with `heavy.mjs`, and report each result line. Break the code once (for example `assetLabel` with no stem), show the failing run, and restore it. Check that no server process stays after each run.
- [x] 4.3 Update the texts of `asset-list.guide.spec.ts`, `image-list.guide.spec.ts`, and `refs.guide.spec.ts` to the new rule. Run the projects `asset-list`, `image-list`, `refs`, `bytes`, `import`, and `product` once each, and report each failure.
- [x] 4.4 Add the changeset of the dependents (patch of each package that depends on `core`, `host-nodejs`, or `workbench-app` and has no changeset of this change). Run `node nodejs/wishem/docs/architecture/render.mjs --check`, and build, typecheck, lint, and test with the filter `...@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Workflow follow-up

- The gate runner runs `check-change.mjs run --ui` (build, typecheck, lint, test, and `test:ui` of each changed package and dependent) and each step of the test guide.
- The final review checks `render.mjs --check`, the margin rule, and the five runs. Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
