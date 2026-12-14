# Tasks

## Task 1: ensure of the byte storage

Read: design.md D4, "Interfaces"; spec `wishem/host-nodejs/byte-storage` (all).

Files: `host-nodejs`: `src/byte-store.ts`, `src/model-folder-storage.ts`, `src/start-construct.ensure.test.ts`, `README.md`; `.changeset/2336-01-host-ensure.md`

Interfaces: produces `StoredBytes.ensure` for Tasks 2, 4, and 5.

- [ ] 1.1 In `src/start-construct.ensure.test.ts`, write the tests of the three scenarios with a real `startConstruct` on a copy of a model folder: a change, a stop, a start, and `ensure`. Show the failing run. Then write `ensure` through the path of `put`. Verify that each test passes. Do the five runs of the test file, as "Rules of the tests" gives them.
- [ ] 1.2 Change the README. Add the changeset (minor of `@thrashplay/wishem-host-nodejs`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-host-nodejs`, each in a slot.

## Task 2: The pipeline history

Read: design.md D1, D2, D3, D4, "Interfaces", "Data Model", "Failure Modes", "Rules of the tests"; spec `wishem/image-pipeline/state-history`, "The workbench keeps the earlier states of each image asset", "What a state holds", "The writer records a state when the pipeline is settled", "A history file that is not correct", "A list of the states gives back the byte index entries".

Files: `image-pipeline`: `src/snapshot.ts`, `src/snapshot.test.ts`, `src/history.ts`, `src/history.test.ts`, `src/node.ts`, `src/index.ts`, `README.md`; `.changeset/2336-02-pipeline-history.md`

Interfaces: consumes `readPipeline` of `2332`. Produces `snapshotOf`, `attachPipelineHistory`, `PipelineHistory`, `PipelineSnapshot`, and `ListedState`.

- [ ] 2.1 In `src/snapshot.test.ts`, write the tests of "What a state holds". Show the failing run. Then write `snapshotOf` and the key. Verify that each test passes.
- [ ] 2.2 In `src/history.test.ts`, write the tests of each scenario of "The workbench keeps the earlier states of each image asset", "The writer records a state when the pipeline is settled", "A history file that is not correct", and "A list of the states gives back the byte index entries", with a real hub, a real temporary folder, a fixed `now`, a fake `ensure`, and `idle()`. Show the failing run. Then write `attachPipelineHistory`: the subscription, the settled check, one entry for each key, at most 50, the write in one step in one queue, `listStates` with the changes, and `hashes`. Verify that each test passes.
- [ ] 2.3 Add the changeset (minor of `@thrashplay/wishem-image-pipeline`). Run Prettier. Run typecheck, lint, and test with the filter of the package, each in a slot.

## Task 3: The note picked, the removal, the garbage plan, the restore, and the promote

Read: design.md D5, D6, D7, D8, D9, "Interfaces"; spec `wishem/image-pipeline/results` (all); spec `wishem/image-pipeline/state-history`, "A restore gives back the pipeline and the picture of a state", "The reconciler applies no rule to a pipeline with a hold", "The refusals of a restore".

Files: `image-pipeline`: `src/actions.ts`, `src/actions.test.ts`, `src/restore.ts`, `src/restore.test.ts`, `src/garbage.ts`, `src/garbage.test.ts`, `src/reconciler.ts`, `src/reconciler.test.ts`, `src/definitions.ts`, `stages/Pipeline.script.json`, `src/run-plan.ts`, `src/run-plan.test.ts`, `src/index.ts`; `.changeset/2336-03-results-and-restore.md`

Interfaces: consumes Task 2. Produces `restoreState`, `removePictures`, `garbagePlan`, `collectGarbage`, `promotePicture`, and `ensure` and `copyToProduct` of `Plan` and of `PipelineHost`.

- [ ] 3.1 Write the tests of "A picked picture has the note picked" for `selectOutput` and for the rule R4 of the reconciler. Show the failing run. Then write the code. Verify that each test passes.
- [ ] 3.2 In `src/garbage.test.ts`, write the tests of "The garbage plan keeps each picture that something needs", with one picture for each rule. Show the failing run. Then write `garbagePlan`. Verify that each test passes.
- [ ] 3.3 In `src/actions.test.ts`, write the tests of "removePictures removes pictures of a stage", "A removal of a kept picture needs force" (the action), "The garbage collect removes only after a confirmation" (the action and the refusal), and "promotePicture makes a picture its own asset". Apply each plan to a real store. Show the failing run. Then write the three actions. Verify that each test passes.
- [ ] 3.4 In `src/restore.test.ts`, write the tests of each scenario of the three restore requirements, with a real store, the reconciler, and a fake task runner. Before each restore, change each value that the restore gives back (the `file` of the file stage, the size of the pipeline, the list of the stages and its order, and the active picture), and check each one after the restore. Check also: no `update/send` after a restore, the kept `runs`, `run`, and `spent`, the hold during the plan (the reconciler sends no input), and the cleared hold after a refused input. Show the failing run. Then add the state field `hold` to the definition of `Pipeline` and to `state` of its sidecar, the hold rule to the reconciler and to each action, and write `restoreState`, and `ensure` and `copyToProduct` in `runPlan`. Verify that each test passes.
- [ ] 3.5 Add the changeset (minor of `@thrashplay/wishem-image-pipeline`). Run Prettier. Run typecheck, lint, and test with the filter of the package, each in a slot.

## Task 4: The agent tools and the guide

Read: design.md D10, "Examples"; spec `wishem/agent/tool-server` (all); spec `wishem/agent/guide` (all).

Files: `agent`: `src/tools/pipeline-history.ts`, `src/tools/pipeline-history.test.ts`, `src/tools/schemas.ts`, `src/tools/types.ts`, `src/mcp.ts`, `src/tool-server.test.ts`, `guide/image-pipeline.md`, `guide/assets.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/system-prompt.test.ts`, `README.md`; `.changeset/2336-04-agent-history-tools.md`

Interfaces: consumes Tasks 2 and 3. The tool context gets `history: PipelineHistory | undefined`.

- [ ] 4.1 In `src/tools/pipeline-history.test.ts`, write the tests of each scenario of the two requirements of `wishem/agent/tool-server`, with a real byte storage and a real history on a temporary folder. Check the record. Show the failing run. Then write the five tools, their schemas, and their definitions. Verify that each test passes, and that `src/tool-server.test.ts` gives the five names.
- [ ] 4.2 In `src/guide-topics.test.ts` and `src/system-prompt.test.ts`, write the tests of the requirement of `wishem/agent/guide`. Show the failing run. Then write the text in STE. Verify that each test passes.
- [ ] 4.3 Change the README. Add the changeset (minor of `@thrashplay/wishem-agent`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-agent`, each in a slot.

## Task 5: The routes and the start

Read: design.md D4, D10, "Interfaces", "Examples"; spec `wishem/image-pipeline/state-history`, "The route of the states".

Files: `workbench-app`: `scripts/pipeline-states-routes.ts`, `src/pipeline-states-routes.test.ts`, `scripts/pipeline-bytes-routes.ts`, `src/pipeline-bytes-routes.test.ts`, `scripts/start.ts`, `src/tools/pipeline-host.ts`, `src/tools/pipeline-host.test.ts`, `src/start.image-history.test.ts`, `README.md`; `.changeset/2336-05-history-routes.md`

Interfaces: consumes Tasks 1 and 2. Produces the route of the states, and `ensure` and `copyToProduct` of the page host, for Task 6.

- [ ] 5.1 In `src/pipeline-states-routes.test.ts` and `src/pipeline-bytes-routes.test.ts`, write the tests of "The route of the states" and of the queries `ensure=1` and `to=product` of the copy route of `2335`, with a real HTTP server and fakes. Show the failing run. Then write the route, and the two queries. Verify that each test passes.
- [ ] 5.2 In `src/start.image-history.test.ts`, write the test of steps 2, 7, and 10 of "The test guide" with real processes: three states that differ in the `file` of the file stage, the size of the pipeline, the list of the stages, and the active picture; a stop, a start, a restore of the second state through the tools with a check of each of these values, and missing bytes. Each wait has its own limit below the limit of the test. Show the failing run. Then attach the history in `scripts/start.ts` with `ensure` of the two byte storages, and give it to the routes and to the tool server. Verify that the test passes. Do the five runs.
- [ ] 5.3 Change the README. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 6: The section Earlier states, the picture menu, and the garbage collect of the page

Read: design.md "UI"; spec `wishem/image-pipeline/state-history`, "The item Earlier states of the image tab", "The states of the panel Earlier states"; spec `wishem/image-pipeline/results`, "A removal of a kept picture needs force", "The garbage collect removes only after a confirmation", "promotePicture makes a picture its own asset"; spec `wishem/design-system/component-catalog`.

Files: `workbench-app`: `src/components/EarlierStates.tsx`, `PictureMenu.tsx`, `ConfirmDialog.tsx`, `StagePictures.tsx`, `StageList.tsx`, `ImageTabPanel.tsx`, `AddImageMenu.tsx`, their test files, `src/tools/use-pipeline-states.ts`, `src/tools/use-pipeline-states.test.ts`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.pipeline.test.tsx`, `src/style-guide/sections/components/HistorySpecimens.tsx`, its specimen test, `tests/image-history.guide.spec.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`; `.changeset/2336-06-earlier-states.md`

Interfaces: consumes Tasks 3 and 5, and the image tab of `2333`.

- [ ] 6.1 Write the component tests of each state of "UI" for `EarlierStates`, `PictureMenu`, and `ConfirmDialog`, of the badge `Picked`, of the accessible names, and of the focus rules. Show the failing run. Then write the components with the toolkit and design tokens only. Verify that each test passes.
- [ ] 6.2 In `src/tools/use-pipeline-states.test.ts` and `src/tools/ProductTool.pipeline.test.tsx`, write the tests of the read of the route (a fake `fetch`), of a restore (the requests and the inputs that `sendInput` gets, for a state whose entity, settings, and active picture differ from the current ones), of a removal with a confirmation, of the garbage collect of one asset and of the project, and of the promote. Show the failing run. Then write the hook and connect the components. Verify that each test passes.
- [ ] 6.3 Add the specimens in each state, in light and dark, and the narrow specimen. Add each specimen to the axe test. Verify that the axe test passes. The screenshot baselines come from the CI run of the pull request.
- [ ] 6.4 Write `tests/image-history.guide.spec.ts` with steps 3 to 9 of "The test guide", with the port name `image-history` and its own project. Run only this spec file in a slot, and only when the brief of the task gives a UI test run. Else record it as "not run: no UI test run in the brief". With a UI test run, do the five runs.
- [ ] 6.5 Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 7: The documents and the dependents

Read: design.md "Data Model", "Package Impact", "Risks / Trade-offs"; spec `wishem/architecture/diagrams`.

Files: `nodejs/wishem/docs/architecture/render.mjs`, `entities-byte-store-light.svg`, `entities-byte-store-dark.svg`, `README.md`; `nodejs/wishem/docs/designer-guide.md`; `nodejs/wishem/docs/roadmap.md`; `nodejs/wishem/CLAUDE.md`; `.changeset/2336-07-dependents.md`

- [ ] 7.1 In `render.mjs`, add the entity `PipelineState` (keys `asset` and `key`) and its relationship to `Bytes` to the entity diagram of the hidden byte store, and change its alt text. Run `node nodejs/wishem/docs/architecture/render.mjs`. Look at the rendered image in each theme, per the `diagrams` skill. Change the text and the table of the diagram in `README.md`, and add the routes `/@wishem/pipeline-states` and `/@wishem/pipeline-bytes` where the document lists the paths of the workbench process. Verify that `render.mjs --check` and the tests of `@thrashplay/wishem-docs-check` pass, in a slot.
- [ ] 7.2 Describe the earlier states, the removal, the garbage collect, the promote, and that the history is local in `docs/designer-guide.md`. In `docs/roadmap.md`, mark the picture versions of #2280 as replaced by this change. Change the lines of `nodejs/wishem/CLAUDE.md` for `image-pipeline` and `host-nodejs`.
- [ ] 7.3 Add the changeset (patch of each dependent of "Package Impact"). Run Prettier.
