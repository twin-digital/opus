# Tasks

## Task 1: The import for a stage, and the host of the page

Read: design.md D3, D6, D10, "Examples", "Rules of the tests"; spec `wishem/workbench/import`, "The import route keeps bytes for a stage"; spec `wishem/image-pipeline/asset-view`, "A view starts a run that costs money only from a click".

Files: `workbench-app`: the import route script (`scripts/import-bytes.ts`) and its test, `src/tools/pipeline-host.ts`, `src/tools/pipeline-host.test.ts`, `src/tools/paid-send.ts`, `src/tools/paid-send.test.ts`, `README.md`; `.changeset/2333-01-import-for-a-stage.md`

Interfaces: produces the query `store=workbench` of the import route, `pagePipelineHost` for Tasks 3 to 5, and `paidSend` for Task 4.

- [x] 1.1 In the test of the import route, write the test of "The import route keeps bytes for a stage", with a real HTTP server. Show the failing run. Then add the query. Verify that each test passes.
- [x] 1.2 In `src/tools/pipeline-host.test.ts`, write the tests of `pagePipelineHost` with a fake input port: the inputs in order, and the stop at a refused input. Show the failing run. Then write it. Verify that each test passes.
- [x] 1.3 In `src/tools/paid-send.test.ts`, write the tests of the three scenarios of "A view starts a run that costs money only from a click" for the function `paidSend`: it wraps the `send` and the `submit` of the `ViewTools` of a component, gets a function that tells if the script of a component has a secret and a read of the user activation, sends nothing with no activation, and throws the error text. For `submit`, it checks only an `update/send` input, for the component that the payload names; each other input goes on with no check. Show the failing run. Then write it. Verify that each test passes.
- [x] 1.4 Change the README. Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 2: The list of the stages and its controls

Read: design.md D2, D3, D4, D9, "UI", "Interfaces"; spec `wishem/image-pipeline/asset-view`, "A row of the list of the stages", "The controls of a row change the pipeline", "Add step offers each stage type", "The panel of the result", "The size and the blank color", "A control shows the state of its plan"; spec `wishem/design-system/component-catalog`.

Files: `workbench-app`: `src/components/StageList.tsx`, `StageRow.tsx`, `AddStepMenu.tsx`, `ResultPanel.tsx`, `AssetSize.tsx`, their test files, `src/tools/use-pipeline.ts`, `src/tools/use-pipeline.test.ts`, `src/style-guide/sections/components/StageListSpecimens.tsx`, its specimen test, `src/style-guide/sections/Components.tsx`; `.changeset/2333-02-stage-list.md`

Interfaces: consumes `readPipeline`, the actions, and `Plan` of `2332`. Produces `StageList`, `AddStepMenu`, and `ResultPanel` (with `AssetSize`) with the prop `run` for Task 4.

- [x] 2.1 Write the component tests of each scenario of the six requirements, with plain props, and check the plan that `run` gets for each control (`setStage`, `moveStage`, `removeStage`, `addStage`, and `setResult` for the size, the color, and the pick). Check that the row `Result` is the last row and has no control, and that each row of a stage has each control. Write the tests of the keyboard and the focus of the list of "UI". Show the failing run. Then write the components with the toolkit and design tokens only. Verify that each test passes.
- [x] 2.2 In `src/tools/use-pipeline.test.ts`, write the tests of the hook: the stage types of the part `code` and of the package, and no new value when no input value changed. Show the failing run. Then write the hook. Verify that each test passes.
- [x] 2.3 Add the specimens of `StageList`, `StageRow`, `AddStepMenu`, `ResultPanel`, and `AssetSize` in each state of "States", in light and dark. Add each specimen to the axe test. Verify that the axe test passes. The screenshot baselines come from the CI run of the pull request.
- [x] 2.4 Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 3: The panel of a stage and the pictures

Read: design.md D5, "UI"; spec `wishem/image-pipeline/asset-view`, "The panel of a stage shows its run", "The run button of a stage", "The button Keep the output", "The body of the panel", "A view that fails stays in the body", "The pictures of a stage and its output".

Files: `workbench-app`: `src/components/StagePanel.tsx`, `StagePictures.tsx`, their test files, `src/style-guide/sections/components/StagePanelSpecimens.tsx`, its specimen test; `.changeset/2333-03-stage-panel.md`

Interfaces: consumes `StageView` and the action `keepOutput` of `2332`. Produces `StagePanel` with the props `run`, `renderView`, and `renderSetting` for Task 4.

- [x] 3.1 Write the component tests of each scenario of the six requirements: the text `costs money`, the run button of a stage that costs money with `action` and the price, `Run again` after a failed and after a stopped run, no run button for a current stage that does not cost money, the text of a changed stage type, and the button `Keep the output` (the plan of `keepOutput` that `run` gets, and no button for a new stage, for a current stage, for a working stage, and for a stage that does not cost money). Show the failing run. Then write the two components. Verify that each test passes.
- [x] 3.2 Add the specimens in each state of "States", in light and dark. Add each specimen to the axe test. Verify that the axe test passes.
- [x] 3.3 Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 4: The image tabs, and the view of File

Read: design.md D1, D5, D6, D8, "UI", "Interfaces"; spec `wishem/workbench/product-panel`; spec `wishem/workbench/page-layout`; spec `wishem/image-pipeline/asset-view` ("The image tab shows the pipeline of an image asset", "The view of the stage type File").

Files: `image-pipeline`: `stages/views/File.tsx`, `File.view.json`, `src/views.test.tsx`, `package.json` (`react` as a peer dependency, and `@thrashplay/wishem-ui` and `@thrashplay/wishem-renderer-react` as dependencies, for the views); `nodejs/wishem/docs/architecture/render.mjs`, `packages-light.svg`, `packages-dark.svg`, `README.md`; `workbench-app`: `src/views.ts`, `src/workbench-tabs.ts`, `src/workbench-tabs.test.ts`, `src/layout-store.ts`, `src/layout-store.test.ts`, `src/use-page-layout.ts`, `src/Page.tsx`, `src/Page.test.tsx`, `src/components/ImageTabPanel.tsx`, `ImageTabHead.tsx`, their test files, `src/components/EntityInspector.tsx`, `src/components/AssetList.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.pipeline.test.tsx`, `src/tools/view-click.ts`, `src/tools/view-click.test.ts`, `src/style-guide/sections/components/ImageTabSpecimens.tsx`, its specimen test, `README.md`; `workbench-archive`: the archive rules and their test; `.changeset/2333-04-image-tabs.md`

Interfaces: consumes Tasks 1 to 3.

- [x] 4.1 In `src/workbench-tabs.test.ts` and `src/layout-store.test.ts`, write the tests of each scenario of the delta of `wishem/workbench/page-layout` that the two modules decide: no tool tab and no app bar place for a pipeline entity, the order of the tabs, the list of the open images in the layout record, a record with an asset that the model does not have, and the menu `More`. Show the failing run. Then change `workbenchTabs` and the layout record. Verify that each test passes.
- [x] 4.2 In `image-pipeline/src/views.test.tsx`, write the tests of the view requirement of `File` with `stubViewTools`, and the test that the view file passes the check of a project view (`checkView`). Show the failing run. Then write the view and its sidecar. Collect it in `workbench-app/src/views.ts` with a second glob, and collect the text of each code file of the stages folder with a glob of raw files, for `stageTypesOf` of `use-pipeline.ts`. Write the test that the page and the workbench process give the same `code` for the stage type `File`. Verify that each test passes.
- [x] 4.2a Write `viewClick(element: HTMLElement, trusted = (event: Event) => event.isTrusted): { isActive: () => boolean; dispose: () => void }`. It adds one capture listener for `click` on the element and keeps the last event for which `trusted(event)` is true. `isActive()` is true only when that event exists and its `eventPhase` is not `Event.NONE` (the dispatch is not done). `dispose` removes the listener. Tests (jsdom, show the failing run first): true in a click handler inside the element; false after the dispatch ends; false for a click outside the element; false for an event that `trusted` refuses, with the default `isTrusted` and `element.dispatchEvent(new MouseEvent('click'))`.
- [x] 4.3 Write the component tests of `ImageTabPanel` and `ImageTabHead` (each state of "States", the two layouts at 900 and at 520 pixels, the reading state), and the tests in `src/Page.test.tsx` and `src/tools/ProductTool.pipeline.test.tsx` of: `Edit image` and the double click, one tab for each asset, the close with the button and with `Delete`, the focus after a close, an asset that leaves the model, a reload, a view of a stage that calls `setField` (the input that `sendInput` gets), and a view of a stage type with a secret whose `send` and `submit` go through `paidSend` of Task 1. Show the failing run. Then write the two components, put the image tabs into `Page.tsx`, and connect `usePipeline`, `pagePipelineHost`, the view of a stage component through the React renderer with its `ViewTools`, the field row of a setting for the store `store`, and `paidSend` around the `send` and the `submit` of the `ViewTools` of each view of the page. Verify that each test passes. Pass `viewClick(<the element of the view>).isActive` as the `isActive` argument of `paidSend`, call `dispose` on unmount, and add the test of the scenario "A view that sends in an effect after the click that selects its stage" (a stage view that sends in an effect after the row click gets the error, and `sendInput` gets no input).
- [ ] 4.4 Add the specimens of `ImageTabPanel`, `ImageTabHead`, and the image tab of the tab list in each state, in light and dark, and the narrow specimen. Add each specimen to the axe test. Verify that the axe test passes.
- [x] 4.5 The dependencies of `image-pipeline` on `ui` and on `renderer-react` are new arrows of the package dependency view. Run `node nodejs/wishem/docs/architecture/render.mjs`, look at the image in each theme, and verify that `render.mjs --check` and the tests of `@thrashplay/wishem-docs-check` pass, in a slot.
- [x] 4.6 Add the changeset (minor of `-workbench-app` and `-image-pipeline`, patch of `@thrashplay/wishem` and `-docs-check`). Run Prettier. Run typecheck, lint, and test for the two packages, one package for each command, each in a slot.

## Task 5: The menu Add image and the dialog

Read: design.md D7, "UI", "Interfaces"; spec `wishem/workbench/import` (all).

Files: `image-pipeline`: `src/actions.ts`, `src/actions.test.ts` (the arguments `width` and `height` of `newImageAsset`); `agent`: `src/tools/schemas.ts`, `src/tools/pipeline.ts`, `src/tools/pipeline.test.ts`, `guide/image-pipeline.md` (the two arguments of `addImageAsset`); `workbench-app`: `src/components/AddImageMenu.tsx`, `NewImageDialog.tsx`, their test files, `src/components/ImportControls.tsx`, `ImportControls.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.assets.test.tsx`, the specimens and their test, each test and each document that names the button `Import images`; `.changeset/2333-05-add-image-menu.md`

- [x] 5.1 Write the tests of the size arguments of `newImageAsset` and of `addImageAsset` (the new image component has `width` and `height`). Show the failing run. Then add the arguments. Verify that each test passes.
- [x] 5.2 Write the tests of "The menu Add image selects files" and "The dialog New image asset". Show the failing run. Then write the menu and the dialog, and change `ImportControls`. Change each test that presses `Import images` (`grep -rn "Import images" nodejs/wishem`). Verify that each test passes.
- [x] 5.3 Add the specimens of `AddImageMenu` and `NewImageDialog` in each state. Add each specimen to the axe test. Verify that the axe test passes.
- [x] 5.4 Add the changeset (minor of `-workbench-app` and `-image-pipeline`, patch of `-agent`). Run Prettier. Run typecheck, lint, and test for the three packages, one package for each command, each in a slot.

## Task 6: The browser test and the documents

Read: design.md "The test guide", "Risks / Trade-offs", "Rules of the tests".

Files: `workbench-app`: `tests/image-tab.guide.spec.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`; `nodejs/wishem/docs/designer-guide.md`; `nodejs/wishem/agent/guide/image-pipeline.md` (the names of the controls); `.changeset/2333-06-documents.md`; `nodejs/wishem/docs/flow-scripts/ui-select.mjs`

- [x] 6.1 Write `tests/image-tab.guide.spec.ts` with steps 2 to 9 of "The test guide", with the port name `image-tab` in the project `tool-tabs`. Run only this spec file: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/image-tab.guide.spec.ts`, and only when the brief of the task gives a UI test run. Else record it as "not run: no UI test run in the brief". With a UI test run, do five runs of the spec file: three plain, and two under load.
- [x] 6.2 Describe the image tab, the menu, the dialog, and the button `Keep the output` in `docs/designer-guide.md`.
- [ ] 6.3 When `1907-asset-row-actions` is on `main`: write the test that `Replace image` of an image asset sets `file` of its file stage (the first stage of the list, when it is a `File` stage), show the failing run, and change the action. When it is not on `main`, record this in the report for the lead agent, and change nothing.
- [x] 6.4 Add the changeset. Run Prettier. Run typecheck and lint with the filter `@thrashplay/wishem-workbench-app`, each in a slot.
