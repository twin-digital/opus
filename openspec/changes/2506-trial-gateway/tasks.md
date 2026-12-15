# Tasks

## Task 1: The type Services and the asset header of Generate

Read: design.md D2, D5; spec `wishem/image-pipeline/generate-stage` requirement "A run asks the service for the pictures"; spec `wishem/image-pipeline/generate-stage` requirement "The service bases of a project"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/workbench/model/definitions/` (new file), `nodejs/wishem/image-pipeline/stages/Generate.ts`, `nodejs/wishem/image-pipeline/stages/generate-requests.ts`, `nodejs/wishem/image-pipeline/src/generate.test.ts`, `nodejs/wishem/image-pipeline/README.md`
Interfaces: produces `SERVICES_TYPE`, `SERVICES_FIELDS`, the type `Services`, and the header `x-wishem-asset`

- [ ] 1.1 Write the tests of "The service of the project", "A setting wins", "The asset of the request", and a stage in no pipeline; show the failing run
- [ ] 1.2 Add the type `Services` and its definition file; implement the service order and the header (D2, D5); verify the tests pass; name `Services` and the header in the README

## Task 2: The package and init

Read: design.md "Context", D5, D6, "Interfaces", "Examples", "Package Impact", "Rules of the tests"; spec `wishem/asset-trial/image-trial-run` requirement "init makes the run folder"; spec `wishem/asset-trial/image-trial-run` requirement "The run configuration"; spec `wishem/asset-trial/image-trial-run` requirement "The secret store of the run"; spec `wishem/asset-trial/image-trial-run` requirement "init points the copy at the gateway"; spec `wishem/asset-trial/image-trial-run` requirement "start begins the time of the run"

Files: `nodejs/wishem/image-trial/package.json` (new), `nodejs/wishem/image-trial/bin/wishem-image-trial.js` (new), `nodejs/wishem/image-trial/src/cli.ts` (new), `nodejs/wishem/image-trial/src/run.ts` (new), `nodejs/wishem/image-trial/src/run.test.ts` (new), `nodejs/wishem/image-trial/README.md` (new), `.repo-kit.yml`, `README.md` (package list through `pnpm update-readme`), `pnpm-lock.yaml`, `nodejs/wishem/docs-check/src/wishem-dependencies.test.ts`, `nodejs/wishem/docs/architecture/README.md` (the sentence of `@thrashplay/wishem`), `nodejs/wishem/CLAUDE.md` (the package list)
Interfaces: consumes `SERVICES_TYPE`, `SERVICES_FIELDS` (Task 1); produces `RunConfig`, `RunFacts`, `initRun`, `readRun`, `startRun`

- [ ] 2.1 Make the package (`private: true`, `type: module`, exports, bin) and run `pnpm install` and `pnpm sync`; run `pnpm update-readme`; add `@thrashplay/wishem-image-trial` to `TOOLS` and to the test names of `wishem-dependencies.test.ts`, to the sentence of `@thrashplay/wishem` in the architecture README, and to the package list of `nodejs/wishem/CLAUDE.md`
- [ ] 2.2 Write the tests of each scenario of the five requirements (also "A new stage of the designer"; the pin check runs through `checkPin` of `trial-game` against a fake pin of the test); show the failing run
- [ ] 2.3 Implement `initRun`, `readRun`, `startRun`, and the commands `init` and `start`; verify the tests pass
- [ ] 2.4 Write the README sections "The run folder", "init", and "start"

## Task 3: The gateway and its limits

Read: design.md D1, D3, D4, "Interfaces", "Sequence", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/trial-gateway` requirement "The gateway forwards with the real keys"; spec `wishem/asset-trial/trial-gateway` requirement "The gateway holds the limits of the run"; spec `wishem/asset-trial/trial-gateway` requirement "The record of the calls"; spec `wishem/asset-trial/trial-gateway` requirement "The gateway holds the criteria"; design.md D7, D8

Files: `nodejs/wishem/image-trial/src/gateway.ts` (new), `nodejs/wishem/image-trial/src/price.ts` (new), `nodejs/wishem/image-trial/src/gateway.test.ts` (new), `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `readRun` (Task 2), `loadGeneratePrice` (`image-pipeline/node`), the fake image service bin; produces `startGateway` (with `fixedTexts` and `clock`), `readGatewayRecord`, `GatewayLine`

- [ ] 3.1 Write the tests of each scenario of the four requirements and of each row of "Failure Modes", with the fake bin as both services; the restart test writes a record with 3 model calls, a run cost of $0.24, and `startedAt` 90 minutes before the clock of the test, and checks that `modelCalls` 3 refuses the next call, and that with `minutes` 180 a clock of +91 minutes is accepted and +181 is refused; show the failing run
- [ ] 3.2 Implement the forward, the tokens, the price (D3), the limits, the record, the lock, and the restart (D4); verify the tests pass; run the process tests 5 times (3 plain, 2 under load)
- [ ] 3.3 Write test guide steps 3 and 4 as `gateway.test.ts` cases with a hub (step 4 with the restored values of 3.1); write the README section "gateway"

## Task 4: The architecture document

Read: design.md "C4 container level (the part that changes)", "Data Model"; spec `wishem/architecture/diagrams` requirement "The diagrams show the image trial gateway"; spec `wishem/architecture/diagrams` requirement "The entity diagram of the image trial run folder"; design.md D8

Files: `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, the SVG files of the container diagram, the package view, and `entities-trial-run-*.svg` (new)
Interfaces: none

- [ ] 4.1 Add the gateway, the image trial command, the run folder, the two services, the relationships (also: the designer agent runs submit and status; the command calls the model service through the gateway [HTTP], reads the state of the driver, and reads and writes the run folder; the gateway reads the product model folder of the copy [file system]), the table rows, the package `image-trial` with its layer, and the entity diagram to `render.mjs` and the README
- [ ] 4.2 Run `render.mjs`; look at each changed diagram in each theme (the `diagrams` skill); verify `render.mjs --check` passes
