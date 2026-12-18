# Tasks

## Task 1: The work folder and the designer settings of init

Read: design.md "Context", D1, D2, "Interfaces", "Rules of the tests", "The test guide", "The architecture document"; spec `wishem/asset-trial/image-trial-run` requirement "init makes the run folder"; spec `wishem/asset-trial/designer-session` requirement "The work folder of a run"; spec `wishem/asset-trial/designer-session` requirement "The designer settings"

Files: `nodejs/wishem/image-trial/src/run.ts`, `nodejs/wishem/image-trial/src/run.test.ts`, `nodejs/wishem/image-trial/src/examples.test.ts`, `nodejs/wishem/image-trial/designer-settings.example.json`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs`
Interfaces: produces `designerSettings`, `DesignerSettings`, `RunFacts.work`, `<run>/work/`, and `private/designer-settings.json` for Tasks 3, 4, and 5

- [x] 1.1 Add tests: `init` makes `work/` (mode 0700) and writes `work` to `run.json`; `private/designer-settings.json` (mode 0600) has the mode, the two additional folders, the allow rules, and the deny rules of D2 in their order, with `WISHEM_SECRETS_FILE` set and not set, and with `XDG_CONFIG_HOME` set; a run folder or a copy inside a kit folder or the pin gives the refusal and makes no folder; show the failing run
- [x] 1.2 Add `designerSettings` and call it from `initRun`; add the refusals; verify the tests of 1.1 and all tests of `run.test.ts` pass
- [x] 1.3 Change `designer-settings.example.json` to the shape of D2 with `/PATH/TO/...` places, and add a test in `examples.test.ts` that `init` writes the same keys and rule forms; verify it passes
- [x] 1.4 Change the README sections "The run folder", "init", and "The example files"; edit the rows "Image trial run folder" and "Image trial command" of the container table and the harness paragraph (README.md:67: the work folder and `designer-settings.json`); run `render.mjs` and `render.mjs --check`

## Task 2: The work folder of a driver session

Read: design.md "Context", D3, "Interfaces", "Rules of the tests", "The test guide", "The architecture document"; spec `wishem/asset-trial/designer-driver` requirement "Open starts a session of one project"; spec `wishem/asset-trial/designer-driver` requirement "Shot saves a screenshot"

Files: `nodejs/wishem/designer-driver/src/args.ts`, `nodejs/wishem/designer-driver/src/args.test.ts`, `nodejs/wishem/designer-driver/src/cli.ts`, `nodejs/wishem/designer-driver/src/cli.test.ts`, `nodejs/wishem/designer-driver/src/index.ts`, `nodejs/wishem/designer-driver/src/page-actions.ts`, `nodejs/wishem/designer-driver/src/page-actions.test.ts`, `nodejs/wishem/designer-driver/tests/driver.ui.test.ts`, `nodejs/wishem/designer-driver/README.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs`
Interfaces: produces `SessionFile.work` and the `--work` option of `open`; Task 5 calls `wishem-driver shot preflight/shot.png --project <copy>`

- [x] 2.1 Add tests. In `driver.ui.test.ts`: `open --work <rel>` records the absolute path and makes the folder, and `shot a.png` from another folder writes `<work>/a.png` as a PNG file. In `cli.test.ts` (fake session, as at `cli.test.ts:110`): the resolve of `shot <rel>` against `work`, `shot <abs>`, and no work folder. In `page-actions.test.ts`: `shot` makes the missing folders. Show the failing run
- [x] 2.2 Implement `--work` in `args.ts` and `open`, `work` in the session file, the resolve in `bodyOf`, and the folder creation in `shot`; verify the tests of 2.1 and all unit tests of `designer-driver` pass, and run the changed UI test 5 times (3 plain, 2 under load); the brief of Task 2 gives a UI test run of `designer-driver`
- [x] 2.3 Change the README of the package (the commands, the session files, the example session with `--work`); edit the row "Designer driver", the paragraph of the designer driver, and the relationship to the run folder in `render.mjs` with the alt text; run `render.mjs` and `render.mjs --check`, and look at the changed SVG files in both themes

## Task 3: The command pictures

Read: design.md "Context", D4, "Interfaces", "Examples", "Rules of the tests", "The test guide", "The architecture document"; spec `wishem/asset-trial/designer-session` requirement "pictures copies the pictures of the slots"; spec `wishem/asset-trial/designer-session` requirement "A run with no work folder"

Files: `nodejs/wishem/image-trial/src/pictures.ts`, `nodejs/wishem/image-trial/src/pictures.test.ts`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/src/index.ts`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs`
Interfaces: consumes `RunFacts.work` (Task 1), `readPipelines`, `readModelFolder`, `slotFile`; produces `copyPictures(run)` for Task 5

- [x] 3.1 Add tests with a copy whose pipeline has a stage with 2 output pictures in the hidden byte store: the slot file and the stage pictures get the names of the spec; a second run removes stale files; a slot with no file and a picture with no bytes give their lines and exit code 0; a run with no `work` key gives the refusal; show the failing run
- [x] 3.2 Implement `copyPictures` and the command `pictures` (USAGE, `runCli`); verify the tests of 3.1 pass
- [x] 3.3 Add the section `pictures` to the README; edit the row "Image trial command", the relationship to the hidden byte stores, the label of the designer agent to the image trial command, the relationship of the designer agent to the run folder in `render.mjs` with the alt text, and the harness paragraph (`pictures`); run `render.mjs` and `render.mjs --check`, and look at the changed SVG files in both themes

## Task 4: The command designer and the run monitor

Read: design.md "Context", D5, D6, "Interfaces", "The flow", "Failure Modes", "Examples", "Rules of the tests", "The test guide", "The architecture document"; spec `wishem/asset-trial/designer-session` requirement "designer starts the designer agent"; spec `wishem/asset-trial/designer-session` requirement "The run monitor stops the run at a refused Read of a picture"; spec `wishem/asset-trial/designer-session` requirement "A run with no work folder"; spec `wishem/asset-trial/image-trial-submit` requirement "The end of a run"

Files: `nodejs/wishem/image-trial/src/designer.ts`, `nodejs/wishem/image-trial/src/designer.test.ts`, `nodejs/wishem/image-trial/src/designer.fixture.ts`, `nodejs/wishem/image-trial/src/submit.ts`, `nodejs/wishem/image-trial/src/submit.test.ts`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/src/index.ts`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs`
Interfaces: consumes `RunFacts.work` and the settings file (Task 1); produces `startDesigner`, `classifyReadRefusal`, `designerPrompt`, and `runDesigner`, which Task 5 uses; the refusal of a missing passing preflight reads `PreflightRecord` (shape in "Interfaces"; Task 5 writes it)

- [x] 4.1 Write the stream-json fixture lines (`designer.fixture.ts`): a Read with an image result, a refused Read with a text result and with a list result, a Read of a missing file, and a `result` line with `permission_denials`. Take the refusal text from one real call of Claude Code 2.1.347 with the cheapest model in a temporary folder with a deny rule, with `--setting-sources ""` (when Claude Code refuses it, use `project` and say so in the report); when the call cannot run, use the documented format and say so in the report
- [x] 4.2 Add unit tests of `classifyReadRefusal` (each fixture line, each picture extension in upper and lower case, a refused text file, a missing file) and of `designerPrompt` (it holds the work-folder rule of "Your files"); show the failing run
- [x] 4.3 Add real-process tests with a fake Claude program: the arguments (with `--setting-sources` and `--strict-mcp-config`), the working folder, the environment (with `WISHEM_DRIVER_PROJECT`, without the three private variables), the standard input, and the transcript (mode 0600, nothing on the standard output); the refusals of a run that has not started, that ended, that has a transcript, with no passing preflight, and with no `work` key; a refused Read of a picture in the window (hold point) ends the run with `read-denied`, exit code 4, and no fake process stays; a refusal after the window (`clock`, `windowMs`) gives a line and no stop; a run that ended before keeps its end; show the failing run
- [x] 4.4 Implement `designer.ts`, the command `designer`, and `read-denied` in `Ended`, `formatStatus`, and the refusal of `submit`; verify the tests of 4.2 and 4.3 and all tests of `submit.test.ts` pass, and run the real-process tests 5 times (3 plain, 2 under load)
- [x] 4.5 Add the section `designer` to the README and the end `read-denied` to the section `status`; edit the rows "Image trial command" and "Image trial run folder", the harness paragraph (`designer`, `designer.jsonl`), and the relationship to the Claude command in `render.mjs` with the alt text; run `render.mjs` and `render.mjs --check`, and look at the changed SVG files in both themes

## Task 5: The preflight, the report, and the procedure

Read: design.md D7, "Interfaces", "Data Model", "The flow", "Failure Modes", "Examples", "Rules of the tests", "The test guide", "The architecture document", "Owner decisions (recommendations)"; spec `wishem/asset-trial/designer-session` requirement "The preflight proves a Read of a picture with the real settings"; spec `wishem/asset-trial/designer-session` requirement "A run with no work folder"; spec `wishem/asset-trial/image-trial-measures` requirement "The evaluation of a run"; spec `wishem/asset-trial/image-trial-procedure` requirement "The procedure names each step in order"; spec `wishem/asset-trial/image-trial-procedure` requirement "The designer agent sees only what it may see"; spec `wishem/architecture/diagrams` requirement "The diagrams show the image trial gateway"; spec `wishem/architecture/diagrams` requirement "The entity diagram of the image trial run folder"

Files: `nodejs/wishem/image-trial/src/preflight.ts`, `nodejs/wishem/image-trial/src/preflight.test.ts`, `nodejs/wishem/image-trial/src/evaluate.ts`, `nodejs/wishem/image-trial/src/evaluate.test.ts`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/src/index.ts`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/entities-trial-run-light.svg`, `nodejs/wishem/docs/architecture/entities-trial-run-dark.svg`
Interfaces: consumes `copyPictures` (Task 3), `startDesigner` and `classifyReadRefusal` (Task 4), and `wishem-driver shot` with a work folder (Task 2); produces `preflight` and `PreflightRecord`

- [x] 5.1 Add real-process tests with a fake driver and a fake Claude program: a pass writes `preflight.json` with the settings sha256, the model, and the setting sources, `preflight.jsonl`, and the lines of the spec; a refused Read of `probe.png` fails three checks; an accepted Read of `private/run.json` fails `private refused`; a wrong colour fails `colour`; no driver session starts no Claude command; a started run and a run with no `work` key give the refusals; a pass followed by `designer` starts it, and a changed settings file after the pass makes `designer` refuse; show the failing run
- [x] 5.2 Implement `preflight.ts` and the command `preflight`; verify the tests of 5.1 pass, and run the real-process tests 5 times (3 plain, 2 under load)
- [x] 5.3 Add a test that the report of `evaluate` gives `preflight: pass at <time>`, `preflight: fail at <time>`, and `preflight: not run`; implement it; verify all tests of `evaluate.test.ts` pass
- [x] 5.4 Add the section `preflight` to the README, and change "The procedure of a trial": open the session with `--work <run>/work`, end each preparation with `preflight` (stop and report on a fail), start the designer agent with `designer <run>` after `start`, and give `private/designer.jsonl` to `scan`; change the paragraph of what the designer agent gets
- [x] 5.5 Edit the row "Image trial run folder", the row "Image trial command" (`preflight`), the harness paragraph (`preflight`, `preflight.json`, `preflight.jsonl`), the label of the image trial command to the designer driver, the alt text of the container diagram, and the entity `Preflight` of the entity diagram of the run folder with its table row and the alt text; run `render.mjs` and `render.mjs --check`, look at the changed SVG files in both themes, and verify each relationship of the spec requirement "The diagrams show the image trial gateway" is in the container diagram
- [x] 5.6 Run the type check, lint, and the tests of `@thrashplay/wishem-image-trial` and `@thrashplay/wishem-designer-driver` through `heavy.mjs`, and do steps 1 to 6 of "The test guide"; verify each result

## Workflow follow-up

- Add one changeset for each distinct change: `@thrashplay/wishem-designer-driver` minor (`open --work` and `shot`), and `@thrashplay/wishem-image-trial` minor for each of the work folder and settings of `init`, `pictures`, `designer` with the run monitor, and `preflight` with the report line.
- The owner step of "The test guide" is the preflight of #2671 with the login of the owner.
- Archive the change after the final review.
