# Tasks

## Task 1: The route that copies bytes, and the import for a stage

Read: design.md D3, D4, D6, "Examples", "Rules of the tests"; spec `wishem/image-pipeline/asset-view`, "The route that copies bytes for the page"; spec `wishem/workbench/import`, "The import route keeps bytes for a stage".

Files: `workbench-app`: `scripts/pipeline-bytes-routes.ts`, `src/pipeline-bytes-routes.test.ts`, the import route script and its test, `scripts/start.ts`, `src/tools/pipeline-host.ts`, `src/tools/pipeline-host.test.ts`, `README.md`; `nodejs/wishem/docs/architecture/README.md` (the paths that the Vite development server answers); `.changeset/2333-01-pipeline-bytes-route.md`

Interfaces: produces `POST /@wishem/pipeline-bytes`, the query `store=workbench` of the import route, and `pagePipelineHost` for Tasks 3 to 5.

- [ ] 1.1 In `src/pipeline-bytes-routes.test.ts`, write the tests of each scenario of "The route that copies bytes for the page" and of each answer code, with a real HTTP server and fake `StoredBytes`. Show the failing run. Then write `pipelineBytesPlugin` in the form of `scripts/secret-routes.ts`, and add it to the plugins of `scripts/start.ts`. Verify that each test passes.
- [ ] 1.2 In the test of the import route, write the test of "The import route keeps bytes for a stage". Show the failing run. Then add the query. Verify that each test passes.
- [ ] 1.3 In `src/tools/pipeline-host.test.ts`, write the tests of `pagePipelineHost` with a fake `fetch` and a fake input port: the copy request, the inputs in order, and no input after a failed copy. Show the failing run. Then write it. Verify that each test passes.
- [ ] 1.4 Change the README and the text of the architecture document. Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 2: The list of the stages and its controls

Read: design.md D1, D2, D3, D8, "UI" (all), "Interfaces"; spec `wishem/image-pipeline/asset-view`, "The asset view shows the pipeline of an image asset", "A row of the list of the stages", "The controls of a row change the pipeline", "Add step offers each stage type", "The size of the asset", "A control shows the state of its plan"; spec `wishem/design-system/component-catalog`.

Files: `workbench-app`: `src/components/AssetView.tsx`, `StageList.tsx`, `StageRow.tsx`, `AddStepMenu.tsx`, `AssetSize.tsx`, their test files, `src/tools/use-pipeline.ts`, `src/tools/use-pipeline.test.ts`, `src/style-guide/sections/components/AssetViewSpecimens.tsx`, its specimen test, `src/style-guide/sections/Components.tsx`; `.changeset/2333-02-stage-list.md`

Interfaces: consumes `readPipeline`, the actions, and `Plan` of `2332`. Produces `AssetView` with the prop `run` for Task 4.

- [ ] 2.1 Write the component tests of each scenario of the six requirements, with plain props, and check the plan that `run` gets for each control. Write the tests of the keyboard and the focus of "UI". Show the failing run. Then write the components with the toolkit and design tokens only. Verify that each test passes.
- [ ] 2.2 In `src/tools/use-pipeline.test.ts`, write the tests of the hook: the stage types of the part `code` and of the package, and no new value when no input value changed. Show the failing run. Then write the hook. Verify that each test passes.
- [ ] 2.3 Add the specimens of `AssetView`, `StageList`, `StageRow`, `AddStepMenu`, and `AssetSize` in each state of "States", in light and dark, and the narrow specimen. Add each specimen to the axe test. Verify that the axe test passes. The screenshot baselines come from the CI run of the pull request.
- [ ] 2.4 Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 3: The panel of a stage and the pictures

Read: design.md D5, "UI"; spec `wishem/image-pipeline/asset-view`, "The panel of a stage shows its run", "The body of the panel", "The body of a stage of a virtual pipeline", "A view that fails stays in the body", "The pictures of a stage and its output", "The asset view says when the picture changed outside the pipeline".

Files: `workbench-app`: `src/components/StagePanel.tsx`, `StagePictures.tsx`, `MismatchCallout.tsx`, their test files, `src/style-guide/sections/components/StagePanelSpecimens.tsx`, its specimen test; `.changeset/2333-03-stage-panel.md`

Interfaces: consumes `StageView` of `2332`. Produces `StagePanel` with the props `renderView` and `renderSetting` for Task 4.

- [ ] 3.1 Write the component tests of each scenario of the six requirements. Show the failing run. Then write the three components. Verify that each test passes.
- [ ] 3.2 Add the specimens in each state of "States", in light and dark. Add each specimen to the axe test. Verify that the axe test passes.
- [ ] 3.3 Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 4: The asset view in the inspector, and the views of File and Result

Read: design.md D1, D5, D6, D8, D9; spec `wishem/workbench/product-panel`; spec `wishem/workbench/page-layout`; spec `wishem/image-pipeline/asset-view`, "The view of the stage type File", "The view of the stage type Result".

Files: `image-pipeline`: `stages/views/File.tsx`, `File.view.json`, `Result.tsx`, `Result.view.json`, `src/views.test.tsx`, `package.json` (`react` as a peer dependency, and `@thrashplay/wishem-ui` and `@thrashplay/wishem-renderer-react` as dependencies, for the views); `nodejs/wishem/docs/architecture/render.mjs`, `packages-light.svg`, `packages-dark.svg`, `README.md`; `workbench-app`: `src/views.ts`, `src/workbench-tabs.ts`, `src/workbench-tabs.test.ts`, `src/components/EntityInspector.tsx`, `src/components/ProductPanel.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.pipeline.test.tsx`, `README.md`; `workbench-archive`: the archive rules and their test; `.changeset/2333-04-asset-view-in-inspector.md`

Interfaces: consumes Tasks 1 to 3.

- [ ] 4.1 In `src/workbench-tabs.test.ts`, write the tests of the two new scenarios of `wishem/workbench/page-layout`. Show the failing run. Then change `workbenchTabs`. Verify that each test passes.
- [ ] 4.2 In `image-pipeline/src/views.test.tsx`, write the tests of the two view requirements with `stubViewTools`, and the test that each view file passes the check of a project view (`checkView`). Show the failing run. Then write the two views and their sidecars. Collect them in `workbench-app/src/views.ts`. Verify that each test passes.
- [ ] 4.3 In `src/tools/ProductTool.pipeline.test.tsx`, write the tests of the two scenarios of `wishem/workbench/product-panel`, of "A step for a virtual pipeline" (the copy request, then the inputs that `sendInput` gets), and of a view of a stage that calls `setField`. Show the failing run. Then put `AssetView` into `EntityInspector.tsx`, and connect it in `ProductPanel.tsx` and `ProductTool.tsx`: `usePipeline`, `pagePipelineHost`, the view of a stage component through the React renderer with its `ViewTools`, and the field row of a setting for the store `store`. Verify that each test passes.
- [ ] 4.4 The dependencies of `image-pipeline` on `ui` and on `renderer-react` are new arrows of the package dependency view. Run `node nodejs/wishem/docs/architecture/render.mjs`, look at the image in each theme, and verify that `render.mjs --check` and the tests of `@thrashplay/wishem-docs-check` pass, in a slot.
- [ ] 4.5 Add the changeset (minor of `-workbench-app` and `-image-pipeline`, patch of `@thrashplay/wishem`). Run Prettier. Run typecheck, lint, and test for the two packages, one package for each command, each in a slot.

## Task 5: The menu Add image and the dialog

Read: design.md D7, "UI"; spec `wishem/workbench/import` (all).

Files: `workbench-app`: `src/components/AddImageMenu.tsx`, `NewImageDialog.tsx`, their test files, `src/components/ImportControls.tsx`, `ImportControls.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.assets.test.tsx`, the specimens and their test, each test and each document that names the button `Import images`; `.changeset/2333-05-add-image-menu.md`

- [ ] 5.1 Write the tests of "The menu Add image selects files" and "The dialog New image asset". Show the failing run. Then write the menu and the dialog, and change `ImportControls`. Change each test that presses `Import images` (`grep -rn "Import images" nodejs/wishem`). Verify that each test passes.
- [ ] 5.2 Add the specimens of `AddImageMenu` and `NewImageDialog` in each state. Add each specimen to the axe test. Verify that the axe test passes.
- [ ] 5.3 Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 6: The browser test and the documents

Read: design.md "The test guide", "Risks / Trade-offs", "Rules of the tests".

Files: `workbench-app`: `tests/asset-view.guide.spec.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`; `nodejs/wishem/docs/designer-guide.md`; `nodejs/wishem/agent/guide/image-pipeline.md` (the names of the controls); `.changeset/2333-06-documents.md`

- [ ] 6.1 Write `tests/asset-view.guide.spec.ts` with steps 2 to 8 of "The test guide", with the port name `asset-view` and its own project. Run only this spec file: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/asset-view.guide.spec.ts`, and only when the brief of the task gives a UI test run. Else record it as "not run: no UI test run in the brief". With a UI test run, do five runs of the spec file: three plain, and two under load.
- [ ] 6.2 Describe the asset view, the menu, and the dialog in `docs/designer-guide.md`.
- [ ] 6.3 When `1907-asset-row-actions` is on `main`: write the test that `Replace image` of an asset with a pipeline entity sets `file` of its file stage, show the failing run, and change the action. When it is not on `main`, record this in the report for the lead agent, and change nothing.
- [ ] 6.4 Add the changeset. Run Prettier. Run typecheck and lint with the filter `@thrashplay/wishem-workbench-app`, each in a slot.
