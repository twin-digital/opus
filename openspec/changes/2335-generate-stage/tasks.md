# Tasks

## Task 1: The option partial of a task

Read: design.md D3, "Interfaces", "Failure Modes", "Rules of the tests"; spec `wishem/update/tasks` (all).

Files: `scripts`: `src/task.ts`, `src/task.test.ts`, `src/stage.ts`, `src/stage.test.ts`; `update`: `src/tasks.ts`, `src/task-runner.ts`, `src/run-task.ts`, `src/tasks.partial.test.ts`, `README.md`; `core`: `src/tasks.ts` (the key `stopping` of an entry, when the type of an entry is there); `nodejs/wishem/agent/guide/tasks.md`; `.changeset/2335-01-task-partial.md`

Interfaces: produces `TaskOptions.partial` and `stopping` of a task entry for Task 3 and for the panel.

- [x] 1.1 In `update/src/tasks.partial.test.ts`, write the tests of each scenario of "A task with the option partial can give a result after a stop", and run the tests of "An error, a stop, and the time limit end a task with no writes" for a task with no `partial`. Use a hold point in the handler. Show the failing run. Then add the option to `task()`, the key `stopping` to the entry, and the wait of 10 seconds to the runner. Verify that each test passes.
- [x] 1.2 Write the test that `stage()` sets `partial`. Show the failing run. Then set it. Verify that each test passes.
- [x] 1.3 Add the option to the topic `tasks` of the guide (one paragraph in "The handler" and one in "The run of a task"). Verify that the guide tests pass.
- [x] 1.4 Add the changeset (minor of `-update` and `-scripts`). Run Prettier. Run typecheck, lint, and test for the two packages, one package for each command, each in a slot.

## Task 2: The fake image service

Read: design.md D2, "Rules of the tests"; spec `wishem/image-generation/fake-image-service` (all).

Files: `fake-image-service`: `src/index.ts`, the files of the service and of the bin, their tests, `README.md`; `.changeset/2335-02-fake-image-service.md`

Interfaces: produces the endpoints and the modes `plain`, `job`, `fail-at`, and `hold` for Tasks 3 and 6.

- [x] 2.1 Write the tests of each scenario of the two requirements, with a real HTTP server on a port of the system. Show the failing run. Then write the endpoints and the modes. Verify that each test passes.
- [x] 2.2 Change the README. Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-fake-image-service`, each in a slot.

## Task 3: The stage type Generate

Read: design.md D1, D2, D3, D7, D12, "Main flow", "Failure Modes", "Examples"; spec `wishem/image-pipeline/generate-stage` (all but "The view of Generate" and "The panel says when the key is missing"); spec `wishem/image-pipeline/cost`, "A run records its price".

Files: `image-pipeline`: `stages/Asset.ts`, `stages/Asset.script.json`, `stages/views/Asset.tsx`, `stages/views/Asset.view.json`, `stages/Generate.ts`, `stages/Generate.script.json`, `stages/generate-requests.ts`, `stages/generate-price.ts`, `src/generate.test.ts`, `src/ids.ts`, `src/definitions.ts`, `package.json` (`@thrashplay/wishem-fake-image-service` as a development dependency); `nodejs/wishem/docs/architecture/` (the files of the package dependency view, through `render.mjs`, for the development dependency on the card); `.changeset/2335-03-generate-stage.md`

Interfaces: consumes `stage()` with `partial` (Task 1) and the fake service (Task 2). Produces `GENERATE_TYPE` and `generatePrice`.

- [x] 3.1 In `src/generate.test.ts`, write the tests of each scenario of the eight requirements: load the script with the loader, call the handler `run` with a fake task context whose `fetch` reaches the fake image service, and read the log of the service. For "A start that is not an action of a person" and "A restart during a run", use the hub of the reconciler tests with the money gate of `2332`. Show the failing run. Then write the definition, the sidecar, `generate-requests.ts` (the three request forms, the two picture forms, the job read, the size rule before the first request, and `detail` of a refused request in the error, as #1931 asks for the example generator), `generate-price.ts`, and the script. Verify that each test passes, and that `checkScripts` gives no problem for the folder `stages`.
- [x] 3.2 In `src/generate.test.ts`, write the test of "Three rounds through a filter" (spec `generate-stage`, "Generate more adds one batch") with the reconciler, a fake task runner that calls the real handlers, and a filter stage of the test with `each`. Show the failing run, or record that it passed at the first run because D14 of the core change gives the behavior.
- [x] 3.3 Run `render.mjs` and verify `render.mjs --check` in a slot. Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-image-pipeline`, each in a slot.

## Task 4: The references, the costs, and the agent tools

Read: design.md D4, D5, D6, D7, D9, D10, D13, "Interfaces", "Examples"; spec `wishem/image-pipeline/picture-references` (all but "The reference control of the panel"); spec `wishem/image-pipeline/cost`, "The totals of the asset and of the project"; spec `wishem/agent/tool-server` (all).

Files: `image-pipeline`: `src/references.ts`, `src/references.test.ts`, `src/actions.ts`, `src/actions.test.ts`, `src/reconciler.ts`, `src/reconciler.test.ts`, `src/definitions.ts`, `src/ids.ts`, `src/cost.ts`, `src/cost.test.ts`, `src/read.ts`, `src/read.test.ts`, `src/index.ts`; `scripts`: `src/stage.ts`, `src/stage.test.ts` (a reference setting as pictures); `agent`: `src/tools/pipeline.ts`, `src/tools/pipeline.test.ts`, `src/tools/schemas.ts`, `src/mcp.ts`, `src/tool-server.test.ts`; `workbench-app`: `scripts/pipeline-bytes-routes.ts`, `src/pipeline-bytes-routes.test.ts`, `scripts/start.ts` (the plugin of the route), `src/tools/pipeline-host.ts`, `src/tools/pipeline-host.test.ts` (`copyBytes` of the page host); `nodejs/wishem/docs/architecture/README.md` (the paths that the Vite development server answers); `.changeset/2335-04-references-and-costs.md`

Interfaces: produces `setReferences`, `referenceLoop`, `pipelineCost`, `projectCost`, the source `generate` of `newImageAsset`, and the rule R3 for Task 5.

- [x] 4.1 In `src/references.test.ts` and `src/actions.test.ts`, write the tests of "A reference setting holds named pictures", "setReferences writes a reference setting", "The refusals of setReferences", and "A loop of references is refused" (the action). Show the failing run. Then write `referenceLoop` and `setReferences`, and the source `generate` of `newImageAsset`. Verify that each test passes.
- [x] 4.2 In `src/reconciler.test.ts`, write the tests of "A reference that follows a component gets its picture", "An asset that is gone", and the loop from a hand edit, with a real hub. Show the failing run. Then add R3 to the reconciler and the problems to `readPipeline`. Verify that each test passes.
- [x] 4.3 In `workbench-app/src/pipeline-bytes-routes.test.ts`, write the tests of "The route that copies bytes for the page" and of each answer code, with a real HTTP server and fake `StoredBytes`, and the test of `copyBytes` of `pagePipelineHost` with a fake `fetch`. Show the failing run. Then write `pipelineBytesPlugin` in the form of `scripts/secret-routes.ts`, add it to the plugins of `scripts/start.ts`, and add `copyBytes` to the page host. Verify that each test passes.
- [x] 4.4 In `src/cost.test.ts`, write the tests of the two cost functions. Show the failing run. Then write them, and `cost` and `references` of the views of `readPipeline`. Verify that each test passes.
- [x] 4.5 In `agent/src/tools/pipeline.test.ts`, write the tests of each scenario of the three requirements of `wishem/agent/tool-server`, with the question of `runStage` of `2332`. Show the failing run. Then write `setReferences`, the price in the question of `runStage`, and the costs of `readPipeline`. Verify that each test passes.
- [x] 4.6 Write the tests of "The stage type Asset gives the picture of a different asset" (the script with a fake task context, the action, and the reconciler). Show the failing run. Then write the definition, the script, the sidecar, and a view that shows the picture and the file of the asset (the reference control of the panel sets it). Verify that each test passes, and that the view passes the check of a project view.
- [x] 4.7 Add the changeset (minor of `-image-pipeline`, `-agent`, and `-scripts`; patch of `-workbench-app`). Run Prettier. Run typecheck, lint, and test for the packages, one package for each command, each in a slot.

## Task 5: The view of Generate, the reference control, and the totals

Read: design.md D8, D9, "UI"; spec `wishem/image-pipeline/generate-stage`, "The view of Generate", "The panel says when the key is missing"; spec `wishem/image-pipeline/picture-references`, "The reference control of the panel"; spec `wishem/image-pipeline/cost`, "The view of Generate shows the price before the run", "The totals of the asset and of the project"; spec `wishem/workbench/import`; spec `wishem/design-system/component-catalog`.

Files: `image-pipeline`: `stages/views/Generate.tsx`, `Generate.view.json`, `stages/views/generate-price.ts`, `src/views.test.tsx`, `src/built-in-stage.ts`, `src/built-in-stage.test.ts`, `src/stage-types.test.ts`; `workbench-app`: `src/components/ReferenceList.tsx`, `ImageTabPanel.tsx`, `src/tools/ImageTabTool.tsx`, `ReferencePicker.tsx`, `PictureOrigin.tsx`, `CostLine.tsx`, `StagePanel.tsx`, `StagePictures.tsx`, `ImageTabHead.tsx`, `AssetList.tsx`, `AddImageMenu.tsx`, their test files, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.pipeline.test.tsx`, `src/style-guide/sections/components/GenerateSpecimens.tsx`, its specimen test; `.changeset/2335-05-generate-view.md`

Interfaces: consumes Tasks 3 and 4, the panel of `2333`, and `use-secrets.ts`.

- [x] 5.1 In `image-pipeline/src/views.test.tsx`, write the tests of "The view of Generate" and "The view of Generate shows the price before the run" with `stubViewTools`, and the test that the view file passes the check of a project view. Show the failing run. Then write the view. Keep one price table: `stages/views/generate-price.ts` is the helper file of the view, and `stages/generate-price.ts` exports from it. Verify that each test passes.
- [x] 5.2 Write the component tests of `ReferenceList`, `ReferencePicker`, `PictureOrigin`, and `CostLine` for each state of "UI", and check the plan of `setReferences` that `run` gets. Write the tests of the callout of the missing key in `StagePanel`, of `Cost` in the head of the image tab (`ImageTabHead`), of the cost line of the assets section, and of the menu item. Show the failing run. Then write the components and connect them. Verify that each test passes.
- [x] 5.3 Add the specimens in each state, in light and dark. Add each specimen to the axe test. Verify that the axe test passes. The screenshot baselines come from the CI run of the pull request.
- [x] 5.4 Add the changeset (minor of `-workbench-app` and `-image-pipeline`). Run Prettier. Run typecheck, lint, and test for the two packages, one package for each command, each in a slot.

## Task 6: The guide, the real answers, and the browser test

Read: design.md D2, D11, "Rules of the tests", "The test guide"; spec `wishem/agent/guide`, "The topic pixellab gives the endpoints of a reference picture and of an edit", "The topic image-pipeline gives the generate stage".

Files: `agent`: `guide/pixellab.md`, `guide/image-pipeline.md`, `src/guide-topics.test.ts`, `src/guide-pixellab.test.ts`, `src/tools/stage-types.ts`, `src/tools/stage-types.test.ts`; `image-pipeline`: `stages/generate-requests.ts`, `src/generate.test.ts`, `src/built-in-stage.ts`; `fake-image-service`: the files of the service and their tests (only when a real answer differs from D2); `workbench-app`: `tests/generate.guide.spec.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `src/start.stage-type.test.ts` (a derived type from `Generate`); `nodejs/wishem/docs/designer-guide.md`; `.changeset/2335-06-guide-and-test.md`

Interfaces: consumes the tool `deriveStageType` and the test file of `2334-stage-types`, and the topic `pixellab` after the fix of #2318.

- [x] 6.1 Send one request to `generate-image-v2` with one reference picture and one to `edit-images-v2`, each for the smallest size, with a test picture of the repository (`FAKE_PNG`) and the key `pixellab` of the secret store of the machine. The owner permitted these two paid calls. Do not print the key, and put no key and no picture of an answer into a file of the repository. Record the date, the status, and the keys of each JSON answer. When the form of a request or of an answer is not the form of D2, change `stages/generate-requests.ts` and its tests, and the fake service, and show the failing run of the changed tests first. When the secret store has no key, or the service refuses the key, stop the task and report it to the lead agent.
- [x] 6.2 In `src/guide-topics.test.ts` and `src/guide-pixellab.test.ts`, write the tests of the two requirements. Show the failing run. Then write the text of `guide/pixellab.md` (the endpoints, the job, the price table, the rows of the sources with the two recorded answers) and of `guide/image-pipeline.md`, in STE. Verify that each test passes.
- [x] 6.2a `deriveStageType` copies each helper file of `stages/` and of `stages/views/` that the script or the view imports by a relative path, under the same name, to the scripts or views folder of the project. It refuses before the first input when a file of that name exists with a different content, and it skips a file with the same content. Write the test with a stage of the test folder whose script imports a helper; show the failing run (#2334 T3-M1).
- [x] 6.3 In `src/start.stage-type.test.ts`, write the test that `deriveStageType` with `from` `Generate` gives a stage type whose script and view pass the check. Show the failing run, or record that it passed at the first run.
- [x] 6.4 Write `tests/generate.guide.spec.ts` with steps 4 to 10 of "The test guide", with the port name `generate` and its own project, and the fake image service on a port of the system. Run only this spec file in a slot, and only when the brief of the task gives a UI test run. Else record it as "not run: no UI test run in the brief". With a UI test run, do five runs: three plain, and two under load.
- [x] 6.5 Describe the generate stage, the stage type `Asset`, the references, the refine, and the costs in `docs/designer-guide.md`. Add the changeset (minor of `-agent`, patch of `-workbench-app`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-agent`, each in a slot.

## Task 7: Remove the guide topics generators and image-filters

Read: design.md D11; spec `wishem/agent/guide`, "The topic tasks gives eachImage and its cache", "guide with no argument gives the list of topics", "guide with a topic gives the text of that topic"; spec `wishem/workbench/start` (all).

Files: `agent`: `guide/generators.md` and `guide/image-filters.md` (removed), `guide/tasks.md`, `guide/pixellab.md`, `guide/assets.md`, `guide/script-api.md`, `prompt/system.md`, `src/guide-generators.test.ts`, `src/guide-generators.run.test.ts`, `src/guide-small-sprites.test.ts`, `src/guide-toolkit.test.ts`, `src/guide-check.test.ts`, `src/guide-pixellab.test.ts`, `src/guide-topics.test.ts`, `src/system-prompt.test.ts`, `README.md`; `workbench-app`: `scripts/call-tools.ts`, `scripts/topic-calls.ts` (removed), `src/call-tools.test.ts`, `src/call-tools.guide.test.ts`, `src/topic-calls.test.ts`, `src/start.generators.guide.test.ts`, `src/start.image-filters.guide.test.ts`, `src/generators-view.guide.test.tsx`, `src/start.session.test.ts`, `tests/fixtures/generators/` and `tests/fixtures/image-filters/` (the fixture files of the moved code), `README.md`; `agent`: `src/test/topics/` (the fixture files of the moved code); `construct-manager`: `src/task-process.no-hub-import.test.ts` (a name in a comment or a fixture); `nodejs/wishem/docs/roadmap.md`, `nodejs/wishem/docs/milestones/static-sprite-pipeline.md`, `nodejs/wishem/docs/milestones/image-generation.md` (one line each: the image pipeline takes the place of the topic); `.changeset/2335-07-remove-old-topics.md`

Interfaces: no code of `src/` of a package but `call-tools.ts` changes. The platform keeps `eachImage`, `image-list`, `newAssets`, and the writes through a reference.

- [x] 7.1 In `src/guide-topics.test.ts` and `src/system-prompt.test.ts`, write the tests of the three requirements: the section `eachImage` of the topic `tasks`, the list of the twelve topics, the error text for a topic that does not exist, and no rule of the system prompt that names `generators` or `image-filters`. Show the failing run. Then move the text of `eachImage` from `guide/image-filters.md` into `guide/tasks.md`, remove the two topic files, and change each other topic and the system prompt that names them (`grep -rn "generators\|image-filters" nodejs/wishem/agent`). Verify that each test passes.
- [x] 7.2 Move the code blocks that the kept tests read into fixture files, with the text of each block unchanged, and make each kept test read its fixtures. A fixture file has the suffix `.txt`, so no lint or type check reads it. Verify that each kept test passes. Record in the report which tests were removed and which were kept. Kept, with the new fixtures:
  - `agent/src/guide-check.test.ts`, the five describes of the `ts` and select examples: `agent/src/test/topics/`.
  - `agent/src/guide-generators.run.test.ts`, each describe (prices, progress, select step, view, repair step): `agent/src/test/topics/`.
  - `workbench-app/src/start.generators.guide.test.ts`: `tests/fixtures/generators/calls.json`. The test puts the address of the fake image service into the calls.
  - `workbench-app/src/start.image-filters.guide.test.ts` (the chain `Snap`, `Fill`, `Best`): `tests/fixtures/image-filters/Snap.ts.txt`, `Fill.ts.txt`, and `Best.ts.txt`.
  - `workbench-app/src/generators-view.guide.test.tsx`: `tests/fixtures/generators/view.tsx.txt`.
  - `workbench-app/src/start.session.test.ts`: `tests/fixtures/generators/calls.json`, in place of `topicCalls`.

  Removed: `agent/src/guide-generators.test.ts`; in `agent/src/guide-small-sprites.test.ts`, the read of `image-filters.md`, the line of the step `Fit` of that topic, and the describe `the Fit block` (they test only the text and the code of the topic); `workbench-app/src/topic-calls.test.ts`. `agent/src/guide-pixellab.test.ts` and `workbench-app/src/call-tools.guide.test.ts` get the new error text.

- [x] 7.3 Write the test that `call-tools.ts --topic generators` stops with a usage problem. Show the failing run. Then remove the option `--topic` and `--service` and their code. Verify that each test of `call-tools` passes.
- [x] 7.4 Change the README files and the three documents. Add the changeset (minor of `@thrashplay/wishem-agent`, patch of `@thrashplay/wishem-workbench-app`): the guide no longer has the topics `generators` and `image-filters`; this closes #1931. Run Prettier. Run typecheck, lint, and test for `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`, one package for each command, each in a slot.
