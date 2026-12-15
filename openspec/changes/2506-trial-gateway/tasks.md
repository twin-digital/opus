# Tasks

## Task 1: The task context gives the props of each script

Read: design.md D10; spec `wishem/scripts/script-contract` requirement "The lookups of the context read the model"

Files: `nodejs/wishem/update/src/run-task.ts`, `nodejs/wishem/update/src/run-task.test.ts`, `nodejs/wishem/construct-manager/src/task-process-child.ts`, `nodejs/wishem/construct-manager/src/task-process.test.ts` (or the existing test file of the task process)
Interfaces: produces the option `propMapOf` of `RunTaskOptions`

- [ ] 1.1 Write the tests: a task of a script reads the props of a component of a second script type of the same set; a component of a type with no script gives no props; a test of the task process with a loaded set of two scripts gives the same; show the failing run
- [ ] 1.2 Add the option `propMapOf` (default: the prop map of the script of the task only); the task process gives the prop maps of each script of the loaded set; verify the tests pass

## Task 2: The type Services and the asset header of Generate

Read: design.md D2, D5; spec `wishem/image-pipeline/generate-stage` requirement "A run asks the service for the pictures"; spec `wishem/image-pipeline/generate-stage` requirement "The service bases of a project"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/workbench/model/definitions/` (new file), `nodejs/wishem/image-pipeline/stages/Generate.ts`, `nodejs/wishem/image-pipeline/stages/generate-requests.ts`, `nodejs/wishem/image-pipeline/src/generate.test.ts`, `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/image-pipeline/stages/Services.ts` (new), `nodejs/wishem/image-pipeline/stages/Services.script.json` (new)
Interfaces: produces `SERVICES_TYPE`, `SERVICES_FIELDS`, the type `Services`, and the header `x-wishem-target`

- [ ] 2.1 Write the tests of "The service of the project", "A setting wins", "The target of the request", and a stage in no pipeline; show the failing run
- [ ] 2.2 Add the type `Services` and its definition file; implement the service order and the header (D2, D5); verify the tests pass; name `Services` and the header in the README; add the script `Services` with no handler and the prop `image`, with no key `stage`; a test with the real loaded set of `stages/` and `runTask` shows that `Generate` reads `image` of `Services` and `stages` and `target` of `Pipeline`

## Task 3: The package and init

Read: design.md "Context", D5, D6, "Interfaces", "Examples", "Package Impact", "Rules of the tests"; spec `wishem/asset-trial/image-trial-run` requirement "init makes the run folder"; spec `wishem/asset-trial/image-trial-run` requirement "The run configuration"; spec `wishem/asset-trial/image-trial-run` requirement "The secret store of the run"; spec `wishem/asset-trial/image-trial-run` requirement "init points the copy at the gateway"; spec `wishem/asset-trial/image-trial-run` requirement "start begins the time of the run"

Files: `nodejs/wishem/image-trial/package.json` (new), `nodejs/wishem/image-trial/bin/wishem-image-trial.js` (new), `nodejs/wishem/image-trial/src/cli.ts` (new), `nodejs/wishem/image-trial/src/run.ts` (new), `nodejs/wishem/image-trial/src/run.test.ts` (new), `nodejs/wishem/image-trial/README.md` (new), `.repo-kit.yml`, `README.md` (package list through `pnpm update-readme`), `pnpm-lock.yaml`, `nodejs/wishem/docs-check/src/wishem-dependencies.test.ts`, `nodejs/wishem/docs/architecture/README.md` (the sentence of `@thrashplay/wishem`), `nodejs/wishem/CLAUDE.md` (the package list)
Interfaces: consumes `SERVICES_TYPE`, `SERVICES_FIELDS` (Task 2); produces `RunConfig`, `RunFacts`, `initRun`, `readRun`, `startRun`

- [ ] 3.1 Make the package (`private: true`, `type: module`, exports, bin) and run `pnpm install` and `pnpm sync`; run `pnpm update-readme`; add `@thrashplay/wishem-image-trial` to `TOOLS` and to the test names of `wishem-dependencies.test.ts`, to the sentence of `@thrashplay/wishem` in the architecture README, and to the package list of `nodejs/wishem/CLAUDE.md`
- [ ] 3.2 Write the tests of each scenario of the five requirements (also "A new stage of the designer"; the pin check runs through `checkPin` of `trial-game` against a fake pin of the test); show the failing run
- [ ] 3.3 Implement `initRun`, `readRun`, `startRun`, and the commands `init` and `start`; verify the tests pass
- [ ] 3.4 Write the README sections "The run folder", "init", and "start"

## Task 4: The gateway and its limits

Read: design.md D1, D3, D4, D7, D8, "Interfaces", "Sequence", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/trial-gateway` requirement "The gateway forwards with the real image key"; spec `wishem/asset-trial/trial-gateway` requirement "The gateway holds the limits of the image calls"; spec `wishem/asset-trial/trial-gateway` requirement "The records of the calls"

Files: `nodejs/wishem/image-trial/src/gateway.ts` (new), `nodejs/wishem/image-trial/src/price.ts` (new), `nodejs/wishem/image-trial/src/gateway.test.ts` (new), `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `readRun` (Task 3), `loadGeneratePrice` (`image-pipeline/node`), the fake image service bin; produces `startGateway` (with `key` and `clock`), `readGatewayRecord`, `GatewayLine`

- [ ] 4.1 Write the tests of each scenario of the three requirements that name the gateway and of each gateway row of "Failure Modes", with the fake bin as the image service; the restart test writes an image record with a run cost of $0.24 and `startedAt` 90 minutes before the clock of the test, and checks that with `minutes` 180 a clock of +91 minutes is accepted and +181 is refused; show the failing run
- [ ] 4.2 Implement the forward, the price (D3), the limits, the record, the lock, and the restart (D4); verify the tests pass; run the process tests 5 times (3 plain, 2 under load)
- [ ] 4.3 Write test guide step 3 as a `gateway.test.ts` case with a hub; write the README section "gateway"

## Task 5: The model command and its limits

Read: design.md D4, D7, D8, D9, "Interfaces", "Sequence", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/trial-gateway` requirement "The model command holds the limits of the model calls"; spec `wishem/asset-trial/trial-gateway` requirement "The records of the calls"

Files: `nodejs/wishem/image-trial/src/model-command.ts` (new), `nodejs/wishem/image-trial/src/model-command.test.ts` (new), `nodejs/wishem/image-trial/bin/wishem-image-trial-model.js` (new), `nodejs/wishem/image-trial/package.json`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `readRun`, `startRun` (Task 3); produces `runModelCommand`, `readModelRecord`, `ModelLine`, the bin `wishem-image-trial-model`

- [ ] 5.1 Write the tests of each scenario of the requirement of the model command and of the model lines of "The records of the calls" (also a line of the phase `host` that does not count, the tokens with the cache counts, no system text in a line or an answer file, a non-zero exit of the fake that counts, and a fake Claude command that the test kills before it ends leaves one `started` line, and the next call sees a count of 1), with a fake Claude command that the test writes; write test guide step 4 (the model record with 3 calls of the run, `modelCalls` 3); show the failing run
- [ ] 5.2 Implement `runModelCommand`, `readModelRecord`, and the bin (D9); verify the tests pass; run the process tests 5 times (3 plain, 2 under load)
- [ ] 5.3 Write the README section "The model command" with the environment of the workbench of a run (`WISHEM_SECRETS_FILE`, `WISHEM_JUDGE_CRITERIA`, `WISHEM_MODEL_LOG`, `WISHEM_MODEL_COMMAND`, `WISHEM_IMAGE_TRIAL_RUN`)

## Task 6: The architecture document

Read: design.md "C4 container level (the part that changes)", "Data Model"; spec `wishem/architecture/diagrams` requirement "The diagrams show the image trial gateway"; spec `wishem/architecture/diagrams` requirement "The entity diagram of the image trial run folder"; design.md D8

Files: `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, the SVG files of the container diagram, the package view, and `entities-trial-run-*.svg` (new)
Interfaces: none

- [ ] 6.1 Add the gateway, the model command, the image trial command, the run folder, the image service, the relationships of the requirement (also: the designer agent runs submit and status; the command runs the model command, reads the state of the driver, and reads and writes the run folder; the gateway reads the product model folder of the copy [file system]), the table rows, the package `image-trial` with its layer, and the entity diagram to `render.mjs` and the README
- [ ] 6.2 Run `render.mjs`; look at each changed diagram in each theme (the `diagrams` skill); verify `render.mjs --check` passes
