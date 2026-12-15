# Tasks

## Task 1: The check functions and loadChecks

Read: design.md "Context", D1, D2, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/check-stages` requirement "A check gives a verdict with its measures"; spec `wishem/image-pipeline/check-stages` requirement "The picture checks"; spec `wishem/image-pipeline/check-stages` requirement "The set checks"

Files: `nodejs/wishem/image-pipeline/stages/image-checks.ts` (new), `nodejs/wishem/image-pipeline/src/image-checks.test.ts` (new), `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/README.md`
Interfaces: produces `checks`, `Checks`, `Verdict`, `Rgba`, `NamedPicture` (stages/image-checks.ts) and `loadChecks()` (`./node`)

- [x] 1.1 Write `image-checks.test.ts` with each scenario of the three requirements and each default, with synthetic pictures; show the failing run
- [x] 1.2 Implement the eight checks and `coloursOf` (D2); verify the tests pass
- [x] 1.3 Add `loadChecks()` to `src/node.ts` and a test that it gives the same verdicts; add `loadChecks` to the exports table of the README

## Task 2: The picture check stage types

Read: design.md "Context", D3, "Interfaces", "Examples", "Rules of the tests"; spec `wishem/image-pipeline/check-stages` requirement "The picture check stage types"; spec `wishem/image-pipeline/built-in-stages` requirement "The types of Wishem are in the package"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/image-pipeline/stages/Size check.ts` (new, and one script `<label>.ts` and sidecar `<label>.script.json` for each of the five types, named by the label of the type), `nodejs/wishem/workbench-app/src/tools/use-pipeline.test.ts`, `nodejs/wishem/image-pipeline/src/check-stages.test.ts` (new), `nodejs/wishem/image-pipeline/src/built-in-stage.test.ts`, `nodejs/wishem/workbench/model/definitions/` (new files), `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/scripts/src/read-sources.test.ts`, `nodejs/wishem/construct-manager/src/recorded-library.child.test.ts`, `nodejs/wishem/workbench/src/model.test.ts`, `nodejs/wishem/workbench/src/start.test.ts`, `nodejs/wishem/workbench-archive/src/archive/copy-rules.test.ts`
Interfaces: consumes `checks` (Task 1)

- [x] 2.1 Write the tests of each scenario of "The picture check stage types" and the changed scenarios of "The types of Wishem are in the package"; show the failing run
- [x] 2.2 Add the IDs, the definitions, the scripts, and the sidecars (D3); write the definition files of the workbench model of the repository; verify the tests and the test of the repository definitions pass
- [x] 2.3 Add the five types to the section of the stage types of the README

## Task 3: The set check stage types

Read: design.md "Context", D4, "Interfaces", "The test guide", "Rules of the tests"; spec `wishem/image-pipeline/check-stages` requirement "The set check stage types"; spec `wishem/image-pipeline/built-in-stages` requirement "The types of Wishem are in the package"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/image-pipeline/stages/Set palette check.ts` (new, and one script `<label>.ts` and sidecar `<label>.script.json` for each of the three types, named by the label of the type), `nodejs/wishem/image-pipeline/src/check-stages.test.ts`, `nodejs/wishem/workbench/model/definitions/` (new files), `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/workbench-app/src/e2e-server.modes.test.ts`
Interfaces: consumes `checks` (Task 1)

- [x] 3.1 Write the tests of each scenario of "The set check stage types", with a hub in the test process and references that follow two pipelines (test guide steps 2 to 4); show the failing run
- [x] 3.2 Add the IDs, the definitions, the scripts, and the sidecars (D4); write the definition files; verify the tests pass
- [x] 3.3 Add the three types to the README

## Task 4: The guide topic

Read: design.md "Context", D3, D4; spec `wishem/agent/guide` requirement "The topic image-pipeline gives the check stage types"

Files: `nodejs/wishem/agent/guide/image-pipeline.md`, the guide test of `nodejs/wishem/agent` that reads the topics
Interfaces: none

- [x] 4.1 Add a test that the topic names each of the eight types and its settings, and gives the unit of the settings in percent and in pixels; show the failing run
- [x] 4.2 Write the section of the check stage types in `image-pipeline.md`, with the meaning and the unit of each setting; verify the test and the type check of the code examples of the guide pass
