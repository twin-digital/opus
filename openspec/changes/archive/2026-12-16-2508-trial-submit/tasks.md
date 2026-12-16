# Tasks

## Task 1: The made-in-Wishem check

Read: design.md "Context", D2, "Interfaces", "Rules of the tests"; spec `wishem/asset-trial/image-trial-submit` requirement "The made-in-Wishem check"

Files: `nodejs/wishem/image-trial/src/made.ts` (new), `nodejs/wishem/image-trial/src/made.test.ts` (new), `nodejs/wishem/image-trial/package.json`, `pnpm-lock.yaml`, `nodejs/wishem/docs/architecture/packages-*.svg`
Interfaces: consumes `readPipelines`, `stageTypesOf` (`image-pipeline`), `readModelFolder` (`host-nodejs`); produces `madeInWishem`, `Made`

- [x] 1.1 Write the tests of each scenario of the requirement and of each outcome of D2 (an `Asset` chain, a loop, an `image-call` hash, an `import` hash in the references of `Generate`); show the failing run
- [x] 1.2 Implement `madeInWishem` (D2); verify the tests pass
- [x] 1.3 Add the new dependencies of `image-trial` (`host-nodejs`, `change-check`, `art-judge`, `construct-manager`, and each other new one) to `package.json`; run the render script of the package dependency view; verify `render.mjs --check` passes

## Task 2: The final check

Read: design.md D1, D2, D3, "Interfaces", "Failure Modes", "Rules of the tests"; spec `wishem/asset-trial/image-trial-submit` requirement "The final check"; spec `wishem/asset-trial/image-trial-submit` requirement "The scripts that can reach the criteria"

Files: `nodejs/wishem/image-trial/src/final-check.ts` (new), `nodejs/wishem/image-trial/src/final-check.test.ts` (new), `nodejs/wishem/image-trial/src/scan-scripts.ts` (new), `nodejs/wishem/image-trial/src/scan-scripts.test.ts` (new)
Interfaces: consumes `loadChecks`, `loadJudge` (`image-pipeline/node`), `writePng` (`art-judge`), `madeInWishem` (Task 1), `RunFacts` (#2506); produces `finalCheck`, `scanScripts`, `SlotResult`, `SubmitResult` (also for #2509)

- [x] 2.1 Write the tests of each scenario of the two requirements, the gate set of D1, a run of 2 slots with skipped set checks, and the thresholds; show the failing run
- [x] 2.2 Implement `finalCheck` and `scanScripts`; verify the tests pass

## Task 3: submit, status, and the record

Read: design.md D4, D5, "Interfaces", "Sequence", "Examples", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-submit` requirement "submit freezes the set and runs the final check"; spec `wishem/asset-trial/image-trial-submit` requirement "The result for the designer"; spec `wishem/asset-trial/image-trial-submit` requirement "The end of a run"; spec `wishem/asset-trial/image-trial-submit` requirement "The record of a submit"

Files: `nodejs/wishem/image-trial/src/submit.ts` (new), `nodejs/wishem/image-trial/src/submit.test.ts` (new), `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/change-check/src/index.ts`, `nodejs/wishem/change-check/README.md`
Interfaces: consumes `finalCheck` (Task 2), `waitQuiet` (`change-check`), `readGatewayRecord`, `readModelRecord`, the model command (#2506), `createModelHost`, `readCriteriaFile` (#2505); produces `submit`, `runStatus`, the commands `submit` and `status`

- [x] 3.1 Export `waitQuiet` and `Quiet` from `change-check` and name them in its README
- [x] 3.2 Write the tests of each scenario of the four requirements and of test guide steps 2 to 4 (a check that the output holds no threshold, no fake criteria, and no private path); show the failing run
- [x] 3.3 Implement `submit`, `runStatus`, the state, the end `model-calls`, the lock (its wait takes the clock of the test, a hold point), the output, and the record; verify the tests pass; run the process tests 5 times (3 plain, 2 under load)
- [x] 3.4 Write the README sections "submit" and "status"

## Task 4: The entity diagram of the run folder

Read: design.md "Data Model"; spec `wishem/architecture/diagrams` requirement "The entity diagram of the image trial run folder"

Files: `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/entities-trial-run-*.svg`
Interfaces: none

- [x] 4.1 Add `Submit` and "Has" to the entity diagram and its text; run `render.mjs`; look at the diagram in each theme; verify `render.mjs --check` passes
