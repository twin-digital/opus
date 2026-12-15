# Tasks

## Task 1: The generated type Settings

Read: design.md D3; spec `wishem/scripts/script-contract` (all).

Files: `scripts`: `src/script-types.ts`, `src/script-types.test.ts`, `README.md`; `.changeset/2334-01-scripts-settings-type.md`

Interfaces: produces the type `Settings` of `<Name>.script.gen.ts` for Tasks 2 and 4.

- [x] 1.1 In `src/script-types.test.ts`, write the tests of the two scenarios and of a script with no key `stage`. Show the failing run. Then write the type in the generator. Verify that each test passes.
- [x] 1.2 Change the README. Add the changeset (minor of `@thrashplay/wishem-scripts`). Run Prettier. Run typecheck, lint, and test with the filter `@thrashplay/wishem-scripts`, each in a slot.

## Task 2: The tool addStageType and the sidecar argument

Read: design.md D1, D2, D5, D6, "Interfaces", "Examples"; spec `wishem/agent/tool-server`, "The tool addStageType adds a stage type", "The refusals of addStageType", "writeScript accepts the key stage of the sidecar", "removeComponentType keeps a stage type that a pipeline uses"; spec `wishem/image-pipeline/stage-types`, "A wish makes a stage type in the project", "A stage type of a wish costs money by its secret", "A stage whose stage type is gone".

Files: `agent`: `src/tools/stage-types.ts`, `src/tools/stage-types.test.ts`, `src/tools/schemas.ts`, `src/tools/write-code.ts`, `src/tools/write-code.test.ts`, the tool of `removeComponentType` and its test, `src/mcp.ts`, `src/tool-server.test.ts`, `README.md`; `image-pipeline`: `src/read.ts`, `src/read.test.ts`, `src/reconciler.ts`, `src/reconciler.test.ts` (a stage with no stage type); `.changeset/2334-02-add-stage-type.md`

Interfaces: consumes `STAGE_FIELDS` and `StageSidecar` of `2332`. Produces `addStageType` for Task 4.

- [x] 2.1 In `src/tools/stage-types.test.ts`, write the tests of each scenario of the two requirements of `addStageType`. Check the record: one `store/add-component-type` with the source of the wish, and no input for a refusal. Show the failing run. Then write the tool, its schema, and its definition in `src/mcp.ts`. Verify that each test passes.
- [x] 2.2 In `src/tools/write-code.test.ts`, write the tests of "writeScript accepts the key stage of the sidecar". Show the failing run. Then add the key to the schema of the sidecar argument and to the write. Verify that each test passes.
- [x] 2.3 Write the test of "removeComponentType keeps a stage type that a pipeline uses". Show the failing run. Then add the refusal. Verify that each test passes.
- [x] 2.4 In `image-pipeline`, write the tests of "A stage whose stage type is gone" for `readPipeline` and for the feed of the reconciler, and the test of "A stage type of a wish costs money by its secret" with the reconciler and a hub that has the money gate. Show the failing run. Then write the code. Verify that each test passes.
- [x] 2.5 Add the changeset (minor of `-agent`, minor of `-image-pipeline`). Run Prettier. Run typecheck, lint, and test for the two packages, one package for each command, each in a slot.

## Task 3: The tool deriveStageType

Read: design.md D4, "Interfaces", "Failure Modes"; spec `wishem/agent/tool-server`, "The tool deriveStageType copies a stage type of Wishem"; spec `wishem/image-pipeline/stage-types`, "A derived stage type is a copy in the project".

Files: `image-pipeline`: `src/node.ts`, `src/built-in-stage.ts`, `src/built-in-stage.test.ts`; `agent`: `src/tools/stage-types.ts`, `src/tools/stage-types.test.ts`, `src/tools/schemas.ts`, `src/mcp.ts`, `src/tool-server.test.ts`; `.changeset/2334-03-derive-stage-type.md`

Interfaces: produces `readBuiltInStage` and `deriveStageType`. When `2335` adds `Generate`, the tool offers it with no change.

- [x] 3.1 In `image-pipeline/src/built-in-stage.test.ts`, write the tests of `readBuiltInStage` for `File`, for `Pipeline` (no value: it is not a stage type), and for a label that is not a stage type of Wishem. Show the failing run. Then write it. Verify that each test passes.
- [x] 3.2 In `agent/src/tools/stage-types.test.ts`, write the tests of each scenario of the two requirements: the inputs and their source, the new IDs, `stage.from`, the stored wish, the refusals with no input, and the undo of the wish. Show the failing run. Then write the tool through the write path of `writeScript` and `writeView`. Verify that each test passes.
- [x] 3.3 Add the changeset (minor of `-agent` and `-image-pipeline`). Run Prettier. Run typecheck, lint, and test for the two packages, one package for each command, each in a slot.

## Task 4: The guide, the system prompt, and the proof

Read: design.md D7, "Examples", "Rules of the tests", "The test guide"; spec `wishem/agent/guide` (all); spec `wishem/image-pipeline/stage-types`, "A flipped picture".

Files: `agent`: `guide/stage-types.md`, `guide/image-pipeline.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/guide-pixellab.test.ts`, `src/system-prompt.test.ts`; `workbench-app`: `src/call-tools.guide.test.ts` (the list and the error text of the topics), `src/start.stage-type.test.ts`, `tests/fixtures/stage-type/` (`arrow.png`, `Flip.ts`, the calls of the scripted adapter); `nodejs/wishem/docs/designer-guide.md`; `.changeset/2334-04-guide-and-proof.md`

Interfaces: consumes Tasks 1 to 3, and the tools of `2332`.

- [x] 4.1 In `src/guide-topics.test.ts` and `src/system-prompt.test.ts`, write the tests of the two requirements of `wishem/agent/guide`. Show the failing run. Then write `guide/stage-types.md` in STE with the example of "Examples", one paragraph of `guide/image-pipeline.md` that names the new topic, and the text of the system prompt. Verify that each test passes.
- [x] 4.2 In `workbench-app/src/start.stage-type.test.ts`, write the test of "The proof of the wish" with real processes and the scripted adapter: `addStageType`, `writeScript` with the fixture `Flip.ts`, `putImage` or the import of `arrow.png`, `addImageAsset`, `addStage`, and `runStage` with `wait`. Compare the pixels. Write the test `derived` of step 3 of "The test guide". Show the failing run, or record that a test passed at the first run and why. Do the five runs.
- [x] 4.3 Describe a stage type of a wish and a derived stage type in `docs/designer-guide.md`.
- [x] 4.4 Add the changeset (minor of `-agent`, patch of `-workbench-app` and `@thrashplay/wishem`). Run Prettier. Run typecheck, lint, and test for `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`, one package for each command, each in a slot.
