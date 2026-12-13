# Tasks

## Task 1: The sidecar key stage and stage()

Read: design.md D2, D3, D4, D5, D14, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/stage-contract` (all); spec `wishem/scripts/script-contract`, "The sidecar of a script can mark a stage type".

Files: `scripts`: `src/stage.ts`, `src/stage.test.ts`, `src/png.ts`, `src/png.test.ts`, `src/sidecar.ts`, `src/sidecar.test.ts`, `src/types.ts`, `src/check.ts`, `src/check.test.ts`, `src/index.ts`, `package.json` (`fast-png` from the catalog), `README.md`; `.changeset/2332-01-scripts-stage.md`

Interfaces: produces `stage`, `stageMark`, `StageSidecar`, `StageRequest`, `StageOutcome`, `StageContext`, `StagePicture`, `STAGE_FIELDS`, and `RESERVED_NOTES` for each later task and for the changes `2333` to `2336`.

- [ ] 1.1 In `src/sidecar.test.ts`, write the tests of each scenario of "The key stage of a sidecar" (the part of the sidecar) and "The sidecar of a script can mark a stage type". Show the failing run. Then add `stage` to `ScriptSidecar` and `LoadedScript`, and parse it in `parseScriptSidecar`. Verify that each test passes.
- [ ] 1.2 In `src/png.test.ts`, write the tests of "The stage context" (decode, encode, and bytes that are not a PNG picture). Show the failing run. Then write `src/png.ts` with `fast-png` (RGBA, 8 bits). Verify that the root entry still uses no Node.js API (`pnpm build --filter @thrashplay/wishem-scripts` in a slot).
- [ ] 1.3 In `src/stage.test.ts`, write the tests of each scenario of "stage makes the script of a stage type", "The result of a run", "A run replaces the output or adds to it", "The other writes of a run", and "The outcomes of make", with a fake task context. Show the failing run. Then write `stage()` in `src/stage.ts` on `task()`: the request, the puts, the items with `run` and `number`, one item for each hash, `stageMark`, the run that adds and the run that replaces (D14), and the writes. Verify that each test passes.
- [ ] 1.4 In `src/check.test.ts`, write the test of the problem `the script of a stage type is made with stage()`. Show the failing run. Then add the rule to `checkScripts`. Verify that each test passes.
- [ ] 1.5 Export the new names from `src/index.ts`. Change the README. Add the changeset (minor of `@thrashplay/wishem-scripts`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-scripts`, each in a slot.

## Task 2: The package image-pipeline: the model and the mark

Read: design.md D1, D3, D4, D10, D11, D13, "Interfaces", "Data Model"; spec `wishem/image-pipeline/pipeline-model` (all but "A build holds only the active picture"); spec `wishem/image-pipeline/run-rules`, "A pipeline is settled when no rule is open".

Files: new package `nodejs/wishem/image-pipeline`: `package.json` (private, `name`, `description`, `type`, `exports` with `source`), `src/index.ts`, `src/ids.ts`, `src/definitions.ts`, `src/stage-types.ts`, `src/mark.ts`, `src/mark.test.ts`, `src/read.ts`, `src/read.test.ts`, `src/test/models.ts`, `README.md`; `.repo-kit.yml` (the entry of the package); root `README.md` (through `pnpm update-readme`); `pnpm-lock.yaml`; `nodejs/wishem/docs/architecture/render.mjs`, `packages-light.svg`, `packages-dark.svg`, `README.md` (the row of the package table); `nodejs/wishem/CLAUDE.md` (the package list); `.changeset/2332-02-image-pipeline-model.md`

Interfaces: consumes `StageSidecar` and `StagePicture` of Task 1. Produces `readPipeline`, `readPipelines`, `componentMark`, `PipelineState`, `PipelineView`, `StageView`, `StageType`, `FILE_TYPE`, `RESULT_TYPE`, and `builtInDefinitions`.

- [ ] 2.1 Make the package folder with its `package.json`, then run `pnpm install` and `pnpm sync`. Add the fixed IDs and `builtInDefinitions` (`File`: the standard fields and `file`; `Result`: the standard fields, `target`, `pick`, `pushed`, and `sized`). Write `imageType`.
- [ ] 2.2 In `src/mark.test.ts`, write the tests of "The mark of a stage tells if it is out of date". Show the failing run. Then write `componentMark` on `stageMark` of `@thrashplay/wishem-scripts`. Verify that each test passes.
- [ ] 2.3 In `src/read.test.ts`, write the tests of each scenario of "A pipeline is an entity of the workbench model", "Each stage type has the standard fields", "A picture has a label", "An image asset has an image type and a size", and "A pipeline is settled when no rule is open", with the model builders of `src/test/models.ts`. Show the failing run. Then write `readPipeline` and `readPipelines`. Verify that each test passes.
- [ ] 2.4 Run `node nodejs/wishem/docs/architecture/render.mjs`, add the row of the package to the table of the package dependency view, and look at the rendered image in each theme, per the `diagrams` skill. Verify that `render.mjs --check` passes and that the tests of `@thrashplay/wishem-docs-check` pass, in a slot. Add the package to the list of `nodejs/wishem/CLAUDE.md`.
- [ ] 2.5 Add the changeset (minor of `@thrashplay/wishem-image-pipeline`, patch of `@thrashplay/wishem-docs-check`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-image-pipeline`, each in a slot.

## Task 3: The actions

Read: design.md D9, D10, D11, D12, "Interfaces", "Failure Modes"; spec `wishem/image-pipeline/actions` (all).

Files: `image-pipeline`: `src/actions.ts`, `src/actions.test.ts`, `src/run-plan.ts`, `src/run-plan.test.ts`, `src/index.ts`; `.changeset/2332-03-image-pipeline-actions.md`

Interfaces: consumes Task 2. Produces `actions`, `Plan`, `PipelineHost`, and `runPlan` for Task 6 and for `2333`.

- [ ] 3.1 In `src/actions.test.ts`, write the tests of each scenario of "An action gives a plan and sends nothing", "newImageAsset makes an asset and its pipeline" (the inputs only), "setAssetSize writes the size of the asset", "The actions of the stages" with its three requirements of the run, the refusals, and the names (each action and each refusal), and the action `adopt` (the inputs of the rule R5). Apply each plan to a real store of `@thrashplay/wishem-core` and read the pipeline again. Show the failing run. Then write the actions. Verify that each test passes.
- [ ] 3.2 In `src/run-plan.test.ts`, write the tests of the copy before the inputs, the stop at a refused input, and a copy that fails. Show the failing run. Then write `runPlan`. Verify that each test passes.
- [ ] 3.3 Add the changeset (minor of `@thrashplay/wishem-image-pipeline`). Run Prettier. Run typecheck, lint, and test with the filter of the package, each in a slot.

## Task 4: The reconciler

Read: design.md D6, D9, D10, D11, "Main flow", "Failure Modes", "Rules of the tests"; spec `wishem/image-pipeline/run-rules` (all).

Files: `image-pipeline`: `src/reconciler.ts`, `src/reconciler.test.ts`, `src/test/hub.ts`, `src/index.ts`, `package.json` (`@thrashplay/wishem-hub`); `nodejs/wishem/docs/architecture/` (the files of the package dependency view, through `render.mjs`); `.changeset/2332-04-image-pipeline-reconciler.md`

Interfaces: consumes `readPipeline` and `componentMark` of Task 2. Produces `attachPipelines` for Task 7.

- [ ] 4.1 In `src/reconciler.test.ts`, write the tests of each scenario of "The input of a stage is the output of the stage before it", "An automatic stage that is out of date runs", "Each image asset gets a pipeline entity", "The result stage runs when the size of the asset changes", "A picture that changed outside its pipeline", "A hand edit acts while the workbench runs", and "The rules hold after a rewind and an undo", with a real hub (the stores `store` and `product`), a fake `copyBytes`, and the fake task runner of `src/test/hub.ts`. Wait on `idle()`. Show the failing run. Then write `attachPipelines`: one queue, one `store/write-fields` for each pipeline, the event `run`, the memory of the failed marks, and the rules R5, R6, and R7 with `copyBytes`. The test of "A hand edit while the workbench runs" changes the picture of the asset with an input after the start, with no new `attachPipelines`. Verify that each test passes.
- [ ] 4.2 Run `render.mjs` for the new dependency, and verify `render.mjs --check` in a slot. Add the changeset. Run Prettier. Run typecheck, lint, and test with the filter of the package, each in a slot.

## Task 5: The stage types File and Result, and the built-in scripts folder

Read: design.md D7, D8, D9; spec `wishem/image-pipeline/built-in-stages` (all); spec `wishem/scripts/script-contract`, "A load can hold a built-in scripts folder".

Files: `image-pipeline`: `stages/File.ts`, `stages/File.script.json`, `stages/Result.ts`, `stages/Result.script.json`, `stages/result-picture.ts`, `src/stages.test.ts`, `src/node.ts` (`stagesFolder`), `package.json` (the entry `node`, the folder `stages` in `files`); `scripts`: `src/read-sources.ts`, `src/node.ts`, `src/read-sources.test.ts`, `src/digests.ts`, `src/watch.ts`; `construct-manager`: `src/node/host.ts`, `src/task-process.ts`, `src/script-process.ts` (`scriptProcessOptions`), and their tests (the option `builtInScripts` of the script host and of the task process, and the read paths); `.changeset/2332-05-built-in-stages.md`

Interfaces: consumes `stage()` of Task 1 and the IDs of Task 2. Produces `stagesFolder` and the option `builtInScripts` for Task 7.

- [ ] 5.1 In `scripts/src/read-sources.test.ts`, write the tests of each scenario of "A load can hold a built-in scripts folder". Show the failing run. Then add the folder to the loader, to the digest of the set, to the script host, and to the options and the arguments of the task process of `construct-manager`. Add the read paths of the folder and of the package folders of its dependency closure to `scriptProcessOptions`, for the script host and for the task process. Write the test of "A task of a built-in script under the permission model" with a real task process under `--permission`, and show its failing run first. Verify that each test passes.
- [ ] 5.2 In `image-pipeline/src/stages.test.ts`, write the tests of "The stage type File gives the picture of its file", "The result stage gives one valid picture", "The result stage crops or pads to the size of the asset", and "The result stage writes the active picture into the asset": load the two scripts with the loader, call the handler `run` with a fake task context, and compare the pixels. Show the failing run. Then write the two scripts with `stage()` and the helper `result-picture.ts`. Verify that each test passes, and that `checkScripts` gives no problem for the folder.
- [ ] 5.3 Add the changeset (minor of `-image-pipeline`, `-scripts`, and `-construct-manager`). Run Prettier. Run typecheck, lint, and test for the three packages, one package for each command, each in a slot.

## Task 6: The agent tools and the guide

Read: design.md D7, D12, "Examples"; spec `wishem/agent/tool-server` (all); spec `wishem/agent/guide` (all).

Files: `agent`: `src/tools/pipeline.ts`, `src/tools/pipeline.test.ts`, `src/tools/schemas.ts`, `src/tools/types.ts` (`ByteWriter.read`), `src/tools/write-code.ts`, `src/tools/write-code.test.ts`, the tools of the component types and their tests, `src/mcp.ts`, `src/tool-server.test.ts`, `guide/image-pipeline.md`, `guide/assets.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/guide-pixellab.test.ts`, `src/system-prompt.test.ts`, `package.json` (the dependency `@thrashplay/wishem-image-pipeline`), `README.md`; `nodejs/wishem/docs/architecture/render.mjs`, `packages-light.svg`, `packages-dark.svg`, `README.md` (the table of the package dependency view); `workbench-app`: `src/call-tools.guide.test.ts` (the list and the error text of the topics); `.changeset/2332-06-agent-pipeline-tools.md`

Interfaces: consumes the actions and `runPlan` of Task 3, and `readPipeline` of Task 2. The `PipelineHost` of the agent copies bytes with the byte writers of the tool context.

- [ ] 6.1 In `src/tools/pipeline.test.ts`, write the tests of each scenario of "The tool readPipeline gives the pipeline of an image asset", "The tool addImageAsset makes an image asset with its pipeline", "The tools of the stages", and "The tool runStage runs a stage and waits", with the fixture of `src/tools/assets.test.ts`, a real byte storage, and the reconciler with a fake task runner. Check the record: the type, the payload, and the source of each input. Show the failing run. Then write the tools, their schemas, and their definitions in `src/mcp.ts`. Verify that each test passes, and that `src/tool-server.test.ts` gives the ten names.
- [ ] 6.2 Write the tests of "No tool changes a stage type of Wishem" for each of the seven tools, and of the reads. Show the failing run. Then add the refusal. Verify that each test passes.
- [ ] 6.3 In `src/guide-topics.test.ts` and `src/system-prompt.test.ts`, write the tests of the requirements of `wishem/agent/guide`, and put the new list of topics and the new error text in `src/guide-pixellab.test.ts` and in `workbench-app/src/call-tools.guide.test.ts`. Show the failing run. Then write `guide/image-pipeline.md` and the text of `prompt/system.md` in STE, and one paragraph in `guide/assets.md` that points to the new topic. Verify that each test passes.
- [ ] 6.4 The dependency of `agent` on `image-pipeline` is a new arrow of the package dependency view. Run `node nodejs/wishem/docs/architecture/render.mjs`, look at the image in each theme, and verify that `render.mjs --check` and the tests of `@thrashplay/wishem-docs-check` pass, in a slot.
- [ ] 6.5 Change the README. Add the changeset (minor of `@thrashplay/wishem-agent`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-agent`, each in a slot. Do the five runs of `call-tools.guide.test.ts`, as "Rules of the tests" gives them.

## Task 7: The start of the workbench, the build, and the documents

Read: design.md D7, "Package Impact", "The test guide"; spec `wishem/image-pipeline/built-in-stages`, "The stage types of Wishem are in the package"; spec `wishem/image-pipeline/pipeline-model`, "A build holds only the active picture", "The type Image of a new project is an image type".

Files: `workbench-app`: `scripts/start.ts`, `src/start.image-pipeline.test.ts`, `package.json`, `README.md`; `workbench-archive`: the archive rules and their test (the new package and its folder `stages`), `src/launcher/new-project.ts` and its test (the fields `width` and `height` of the type `Image`); each fixture project of the repository whose tests of this change have an image asset (the two fields in its image type); `nodejs/wishem/docs/glossary.md`, `docs/concepts.md`, `docs/designer-guide.md`, `docs/architecture/README.md`, `docs/architecture/render.mjs`, `docs/architecture/packages-light.svg`, `docs/architecture/packages-dark.svg`, each image of a changed relationship, `docs/roadmap.md`; `.changeset/2332-07-start-and-dependents.md`

Interfaces: consumes `attachPipelines` (Task 4), `stagesFolder` and `builtInScripts` (Task 5), `builtInDefinitions` (Task 2), and the tools (Task 6).

- [ ] 7.1 In `src/start.image-pipeline.test.ts`, write the test of steps 3 to 11 of "The test guide" with real processes and `scripts/call-tools.ts`. Step 11 saves the file with no stop of the workbench. Show the failing run. Then, in `scripts/start.ts`: add the missing definitions and fields at the start, give `builtInScripts` to the script host, attach the reconciler with the stage types of the loaded scripts and `copyBytes` of the byte storages, and give the tool server the state that the pipeline tools read. Verify that the test passes. Do the five runs, as "Rules of the tests" gives them.
- [ ] 7.2 Write the test that the workbench archive holds `image-pipeline/stages/File.ts`. Show the failing run. Then change the archive rules. Write the test of "The type Image of a new project is an image type", show its failing run, and add the two fields in `new-project.ts`. Verify that each test passes.
- [ ] 7.3 Add the terms **pipeline**, **stage**, **stage type**, **result stage**, **active picture**, **label**, and **out of date** to `docs/glossary.md`. Describe the pipeline in `docs/concepts.md` and in `docs/designer-guide.md`. Add the package and the reconciler to the text and the tables of `docs/architecture/README.md` (the workbench process runs the reconciler; no container changes). In `render.mjs` and in the document, change the text of the relationships of the workbench script process and of the task process: each also reads the stages folder of the installed package `image-pipeline`. Run `render.mjs`, look at each changed image in each theme, and verify `render.mjs --check` in a slot. In `docs/roadmap.md`, add the milestone `[WSH] Image pipeline` and its issues, and say that it takes the place of the chain of targets of `[WSH] Static sprite pipeline`.
- [ ] 7.4 The dependencies of `workbench-app` and of `@thrashplay/wishem` on `image-pipeline` are new arrows of the package dependency view. Run `render.mjs`, look at the image in each theme, and verify that `render.mjs --check` and the tests of `@thrashplay/wishem-docs-check` pass, in a slot.
- [ ] 7.5 Add the changeset (minor of `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem`; patch of each dependent of "Package Impact"). Run Prettier. Run typecheck, lint, and test for `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem`, one package for each command, each in a slot.
