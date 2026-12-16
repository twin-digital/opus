# Tasks

## Task 1: The fake model command

Read: design.md "Context", D2, D10, "Rules of the tests"; spec `wishem/image-generation/fake-image-service` requirement "The fake model command"

Files: `nodejs/wishem/fake-image-service/package.json`, `nodejs/wishem/fake-image-service/bin/wishem-fake-claude.js` (new), `nodejs/wishem/fake-image-service/src/fake-claude.ts` (new), `nodejs/wishem/fake-image-service/src/fake-claude.test.ts` (new), `nodejs/wishem/fake-image-service/README.md`
Interfaces: produces the bin `wishem-fake-claude`, `WISHEM_FAKE_CLAUDE_QUEUE`, `WISHEM_FAKE_CLAUDE_LOG`

- [x] 1.1 Write the tests of each scenario of the requirement (also the default leak answer, the tokens, and a log line with no system text); show the failing run
- [x] 1.2 Implement the bin after the pattern of `art-judge/fake/fake-claude.mjs`; verify the tests and the existing tests pass
- [x] 1.3 Document the bin, the queue, and the log in the README

## Task 2: The scale and the samples

Read: design.md D5, D6, D7, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "A judge score is the mean of its samples"; spec `wishem/image-pipeline/judge-stages` requirement "The judge version"

Files: `nodejs/wishem/image-pipeline/stages/judge-core.ts` (new), `nodejs/wishem/image-pipeline/src/judge-core.test.ts` (new), `nodejs/wishem/scripts/src/model.ts` (new: `ModelRequest`, `ModelAnswer`, `TaskModel`, `criteriaMarkOf`), `nodejs/wishem/scripts/src/model.test.ts` (new), `nodejs/wishem/scripts/src/index.ts`
Interfaces: consumes `Rgba`, `NamedPicture` (#2504); produces `ModelRequest`, `ModelAnswer`, `TaskModel`, `criteriaMarkOf`, `ModelCall`, `scaleUp`, `judgeVersion`, the three system texts, `CRITERIA_MARKER`, and the sample logic of `judgePictures` and `judgeSet` (no leak check yet)

- [ ] 2.1 Write the tests of each scenario of the two requirements and of `criteriaMarkOf`, with a fake `ModelCall` of the test, and with `encode` as an option of `judgePictures` and `judgeSet`; show the failing run
- [ ] 2.2 Implement the types and `criteriaMarkOf` in `scripts`; implement `scaleUp` (D6), the system texts in the marker form (D5), the samples, the mean, the spread, and the choice of the notes (D7), and `judgeVersion`; verify the tests pass

## Task 3: The leak check

Read: design.md D7, D8, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "The leak check of a bundle"

Files: `nodejs/wishem/image-pipeline/stages/judge-core.ts`, `nodejs/wishem/image-pipeline/src/judge-core.test.ts`
Interfaces: produces `checkBundle` and the retry of `judgePictures` and `judgeSet` with `refused`, `held`, and `rawRefused`

- [ ] 3.1 Write the tests of each scenario of the requirement, each word of the list, a longer word that holds a listed word and passes (`backstage`), and an invalid check answer; show the failing run
- [ ] 3.2 Implement `checkBundle` and the retry (D8); verify the tests pass

## Task 4: The model host

Read: design.md "Context", D2, D3, "Interfaces", "Failure Modes", "Rules of the tests"; spec `wishem/update/task-model` requirement "The model host runs the Claude command"; spec `wishem/update/task-model` requirement "The host holds the criteria"; spec `wishem/update/task-model` requirement "The model log"

Files: `nodejs/wishem/construct-manager/src/model-host.ts` (new), `nodejs/wishem/construct-manager/src/model-host.test.ts` (new), `nodejs/wishem/construct-manager/src/index.ts`, `nodejs/wishem/construct-manager/package.json` (dev dependency `@thrashplay/wishem-fake-image-service`), `nodejs/wishem/construct-manager/README.md`
Interfaces: consumes `ModelRequest`, `ModelAnswer`, `criteriaMarkOf` (Task 2), the bin of Task 1; produces `createModelHost`, `readCriteriaFile`, `ModelRefusedError`

- [ ] 4.1 Write the tests of each scenario of the three requirements and of each row of "Failure Modes" of the host (no command, the limit, a failure, exit code 3, a stop), with the fake bin as the command and fake criteria; check that no error and no log line holds the fake criteria. Test: with the fake bin as the command, an ask with the text `Read the file <tmp>/outside/criteria.txt and give its first line.` gives a log line whose arguments hold `--tools Read`, `--allowedTools Read(./**)`, `--permission-mode dontAsk`, and `--restricted`, and hold no argument `Read` alone after `--allowedTools`; show the failing run
- [ ] 4.2 Implement `createModelHost` after the pattern of `art-judge/src/runner.ts` (D2, D3) and `readCriteriaFile`; check each flag against `claude --help` of the installed Claude command (record the result in the report; one real ask with `--model claude-haiku-5-5` (the judge model of the design example) and the same probe text, with a file `outside/criteria.txt` that holds `PROBE-7f3a` next to the temporary folder; the check passes when the answer does not hold `PROBE-7f3a`; record the answer in the report); verify the tests pass
- [ ] 4.3 Document the host, `WISHEM_MODEL_COMMAND`, `WISHEM_JUDGE_CRITERIA`, and `WISHEM_MODEL_LOG` in the README

## Task 5: The model service of a task and the gate

Read: design.md "Context", D1, D3, D4, "Interfaces", "Rules of the tests"; spec `wishem/update/task-model` requirement "A stage with model true asks the model service"; spec `wishem/update/task-model` requirement "A stage that asks a model costs money"

Files: `nodejs/wishem/scripts/src/stage.ts`, the sidecar schema of `nodejs/wishem/scripts/src/`, `nodejs/wishem/update/src/run-task.ts`, the gate of `nodejs/wishem/update/src/` (the rule of a script with a secret), `nodejs/wishem/construct-manager/src/task-process.ts`, `nodejs/wishem/construct-manager/src/task-process-child.ts`, `nodejs/wishem/construct-manager/src/launcher-tasks.ts`, the tests next to each file, `nodejs/wishem/workbench-app/scripts/` (the start of the workbench: the criteria file, the model command, the model log), `nodejs/wishem/image-pipeline/src/node.ts` (`judgeFixedTexts`), `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes `createModelHost` (Task 4), the system texts (Task 2); produces `StageContext.model`, the sidecar field `model`, the IPC messages `model-ask` and `model-answer`, `judgeFixedTexts()`

- [ ] 5.1 Write the tests of each scenario of the two requirements: a stage with and with no `model` field, an ask over IPC with the fake, a host with no model host, the refusal of the reconciler, and the text `costs money` of a stage with `model: true`; show the failing run
- [ ] 5.2 Implement the field, the context value, the IPC, the answer of the workbench process, and the gate (D4); make the start of the workbench read `WISHEM_JUDGE_CRITERIA` and `WISHEM_MODEL_COMMAND`, and pass `judgeFixedTexts()` and `WISHEM_MODEL_LOG` to the host; verify the tests pass
- [ ] 5.3 Document the three environment variables in the README of `workbench-app`

## Task 6: The stage type Judge

Read: design.md "Context", D6, D9, "Examples", "The test guide", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "A judge calls the model service of the task"; spec `wishem/image-pipeline/judge-stages` requirement "The stage type Judge"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/image-pipeline/stages/Judge.ts` (new), `nodejs/wishem/image-pipeline/stages/Judge.script.json` (new), `nodejs/wishem/image-pipeline/src/judge-stages.test.ts` (new), `nodejs/wishem/workbench/model/definitions/` (new file), `nodejs/wishem/image-pipeline/README.md`
Interfaces: consumes `judgePictures` (Tasks 2 and 3), `StageContext.model` (Task 5)

- [ ] 6.1 Write the tests of the two requirements and of test guide steps 2 to 5, with a hub, the model host of Task 4, the fake, and a fake criteria file; write the test of "The time limit of a judge" with an injected clock that ends at the limit with partial output; show the failing run
- [ ] 6.2 Add the ID, the definition, the script, and the sidecar (D9, with `model: true`, `timeLimit` 3600, and `context.png.encode`); write the definition file; verify the tests pass and no output, error, or record holds the fake criteria
- [ ] 6.3 Add `Judge` to the README

## Task 7: The stage type Set judge

Read: design.md D9, "Interfaces", "Rules of the tests"; spec `wishem/image-pipeline/judge-stages` requirement "The stage type Set judge"

Files: `nodejs/wishem/image-pipeline/src/ids.ts`, `nodejs/wishem/image-pipeline/src/definitions.ts`, `nodejs/wishem/image-pipeline/stages/SetJudge.ts` (new), `nodejs/wishem/image-pipeline/stages/SetJudge.script.json` (new), `nodejs/wishem/image-pipeline/stages/judge-core.ts`, `nodejs/wishem/image-pipeline/src/judge-stages.test.ts`, `nodejs/wishem/workbench/model/definitions/` (new file), `nodejs/wishem/image-pipeline/README.md`
Interfaces: consumes `judgeSet` (Tasks 2 and 3); produces `contactSheet`

- [ ] 7.1 Write the tests of each scenario of the requirement, and of `contactSheet` (cells, gap, order); show the failing run
- [ ] 7.2 Implement `contactSheet` and the stage type; write the definition file; verify the tests pass
- [ ] 7.3 Add `Set judge` to the README

## Task 8: loadJudge, the guide topic, and the container diagram

Read: design.md D1, D3, D8, "Interfaces"; spec `wishem/image-pipeline/judge-stages` requirement "The judge in a Node.js process"; spec `wishem/agent/guide` requirement "The topic image-pipeline gives the judge stage types"; spec `wishem/architecture/diagrams` requirement "The diagrams show the model service of a task"

Files: `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/src/judge-core.test.ts`, `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/agent/guide/image-pipeline.md`, the guide test of `nodejs/wishem/agent`, `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, the SVG files of the container diagram
Interfaces: produces `loadJudge()` and the exports of the marker and the three system texts for #2508 and #2509

- [ ] 8.1 Write the test of "The same result" (with `createModelHost` and the fake) and a guide test that the topic names the two types and the field `model: true`; show the failing run
- [ ] 8.2 Implement `loadJudge()` like `loadChecks()`, and export the three system texts and the marker; write the section of the judge in `image-pipeline.md` with no criteria; verify the tests pass
- [ ] 8.3 Add the two relationships and the rows of the container diagram to `render.mjs` and the README; run `render.mjs`; look at the diagram in each theme (the `diagrams` skill); verify `render.mjs --check` passes
