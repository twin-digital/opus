# Tasks

## Task 1: The messages path of the fake image service

Read: design.md "Context", D6, "Rules of the tests"; spec `wishem/image-generation/fake-image-service` requirement "The fake image service refuses other paths and methods"; spec `wishem/image-generation/fake-image-service` requirement "The fake image service answers the messages path of a model service"

Files: `nodejs/wishem/fake-image-service/src/service.ts`, `nodejs/wishem/fake-image-service/src/service.test.ts`, `nodejs/wishem/fake-image-service/README.md`
Interfaces: produces `POST /v1/messages` and `queueAnswers(texts)` of the test API

- [ ] 1.1 Write the tests of each scenario of the two requirements (also the 16 MiB limit of the path); show the failing run
- [ ] 1.2 Implement the path, the queue, and the log entry; verify the tests and the existing tests pass
- [ ] 1.3 Document the path and the queue in the README

## Task 2: The model call, the scale, and the samples

Read: design.md "Context", D1, D2, D3, "Interfaces", "Failure Modes", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "A stage calls a model through the task fetch"; spec `wishem/image-pipeline/judge-stages` requirement "A judge score is the mean of its samples"; spec `wishem/image-pipeline/judge-stages` requirement "The judge version"

Files: `nodejs/wishem/image-pipeline/stages/judge-core.ts` (new), `nodejs/wishem/image-pipeline/src/judge-core.test.ts` (new)
Interfaces: consumes `Rgba`, `NamedPicture` (#2504), `SERVICES_TYPE` (#2506), and the fake of Task 1; produces `modelCaller`, `scaleUp`, `judgeVersion`, and the sample logic of `judgePictures` and `judgeSet` (no leak check yet)

- [ ] 2.1 Write the tests of each scenario of the three requirements, with the fake in the test process, and with `encode` as an option of `judgePictures` and `judgeSet`; show the failing run
- [ ] 2.2 Implement `modelCaller` (D1, the service order with `Services`, the errors of "Failure Modes"), `scaleUp` (D2), the samples, the mean, the spread, and the choice of the notes (D3), and `judgeVersion`; verify the tests pass

## Task 3: The leak check

Read: design.md D3, D4, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "The leak check of a bundle"

Files: `nodejs/wishem/image-pipeline/stages/judge-core.ts`, `nodejs/wishem/image-pipeline/src/judge-core.test.ts`
Interfaces: produces `checkBundle` and the retry of `judgePictures` and `judgeSet` with `refused`, `held`, and `rawRefused`

- [ ] 3.1 Write the tests of each scenario of the requirement, each word of the list, a longer word that holds a listed word and passes (`backstage`), and an invalid check answer; show the failing run
- [ ] 3.2 Implement `checkBundle` and the retry (D4); verify the tests pass

## Task 4: The stage type Judge

Read: design.md "Context", D2, D5, "Examples", "The test guide", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "The criteria come from a secret"; spec `wishem/image-pipeline/judge-stages` requirement "The stage type Judge"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/image-pipeline/stages/Judge.ts` (new), `nodejs/wishem/image-pipeline/stages/Judge.script.json` (new), `nodejs/wishem/image-pipeline/src/judge-stages.test.ts` (new), `nodejs/wishem/workbench/model/definitions/` (new file), `nodejs/wishem/image-pipeline/README.md`
Interfaces: consumes `judgePictures` (Tasks 2 and 3)

- [ ] 4.1 Write the tests of the two requirements and of test guide steps 2 to 5, with a hub, the secret store of a test, and the fake; write the test of "The time limit of a judge" with an injected clock that ends at the limit with partial output; show the failing run
- [ ] 4.2 Add the ID, the definition, the script, and the sidecar (D5, with `timeLimit` 3600 and `context.png.encode`); write the definition file; verify the tests pass and no output, error, or record holds the fake key or the fake criteria
- [ ] 4.3 Add `Judge` to the README

## Task 5: The stage type Set judge

Read: design.md D5, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "The stage type Set judge"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/image-pipeline/stages/SetJudge.ts` (new), `nodejs/wishem/image-pipeline/stages/SetJudge.script.json` (new), `nodejs/wishem/image-pipeline/stages/judge-core.ts`, `nodejs/wishem/image-pipeline/src/judge-stages.test.ts`, `nodejs/wishem/workbench/model/definitions/` (new file), `nodejs/wishem/image-pipeline/README.md`
Interfaces: consumes `judgeSet` (Tasks 2 and 3); produces `contactSheet`

- [ ] 5.1 Write the tests of each scenario of the requirement, and of `contactSheet` (cells, gap, order); show the failing run
- [ ] 5.2 Implement `contactSheet` and the stage type; write the definition file; verify the tests pass
- [ ] 5.3 Add `Set judge` to the README

## Task 6: loadJudge and the guide topic

Read: design.md D1, D4, "Interfaces"; spec `wishem/image-pipeline/judge-stages` requirement "The judge in a Node.js process"; spec `wishem/agent/guide` requirement "The topic image-pipeline gives the judge stage types"

Files: `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/src/judge-core.test.ts`, `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/agent/guide/image-pipeline.md`, the guide test of `nodejs/wishem/agent`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/src/gateway.test.ts`
Interfaces: produces `loadJudge()`, `CRITERIA_MARKER`, `judgeSystemText`, `setJudgeSystemText`, and `checkSystemText` for #2508 and the gateway of #2506

- [ ] 6.1 Write the test of "The same result" and a guide test that the topic names the two types and the two secrets; show the failing run
- [ ] 6.2 Implement `loadJudge()` like `loadChecks()`, and export the three system texts and the marker; write the section of the judge in `image-pipeline.md` with no criteria; verify the tests pass
- [ ] 6.3 Write a gateway test: a `Judge` stage of a trial copy (`judge-criteria` = the marker) sends a fixed text, and the fake gets the criteria of `private/criteria.txt`; show the failing run; make the bin of `image-trial` pass the three texts in the marker form as `fixedTexts`; verify the test passes

## Task 7: The warning of the criteria in the Settings panel

Read: design.md "Risks / Trade-offs"; spec `wishem/image-pipeline/judge-stages` requirement "The Settings panel warns on criteria with quotes"

Files: `nodejs/wishem/workbench-app/src/components/SecretKeyForm.tsx`, `nodejs/wishem/workbench-app/src/components/SecretKeyForm.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/SecretsSpecimens.tsx`
Interfaces: none

- [ ] 7.1 Write the tests of the scenario and of a value with no such character; show the failing run
- [ ] 7.2 Show the warning in the form with the design tokens; add the state to the style guide; verify the tests pass
