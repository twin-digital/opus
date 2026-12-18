# Tasks

The apply starts after the changes of #2664 and #2665 merge: the tasks read `animations` and `floor` of the manifest, and change the final check of #2665.

## Task 1: The animation judge and the screenshot judge

Read: design.md "Context", D1, D2, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-submit` requirements "The animation judge", "The screenshot judge"; spec `wishem/image-pipeline/judge-stages` requirements "The judge version", "The judge in a Node.js process"

Files: `nodejs/wishem/image-pipeline/stages/judge-core.ts`, `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/src/judge-core.test.ts`, `nodejs/wishem/image-pipeline/src/judge-fixed-texts.test.ts`, `nodejs/wishem/image-pipeline/src/judge-stages.test.ts` (only the judge version), `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/workbench-app/scripts/model-service.test.ts` (only when a test expects two fixed texts)
Interfaces: produces `judgeAnimation`, `judgeScreenshot`, `animationJudgeSystemText`, `screenshotJudgeSystemText`, `JudgedAnimation`, `JudgedScreenshot` (exported from `./node`), and `judgeFixedTexts()` with four texts, for Task 4 and Task 6

- [x] 1.1 Add tests and show the failing run: in `judge-core.test.ts`, `judgeAnimation` (one ask with four pictures in order, the text of D1 for a loop and for one time with `frameMs` 100 and `null`, the system text with the marker, at most 3 notes, a problem with too few samples) and `judgeScreenshot` (one ask with one picture of 608 x 688, the slot list of D2, at most 5 notes); the judge version `j3/...`; in `judge-fixed-texts.test.ts`, the four texts in the order picture, set, animation, screenshot
- [x] 1.2 Add the two judges and the two system texts to `stages/judge-core.ts`, add them to `Judge` of `src/node.ts`, and give four texts from `judgeFixedTexts()`; change `judgeVersion` to `j3`; verify each test of `image-pipeline` passes, and the tests of `workbench-app/scripts/model-service.test.ts` pass (`heavy.mjs`)
- [x] 1.3 Change the README row of `loadJudge()` (the four judges, four fixed texts); run Prettier on each changed file, and the type check and lint of `image-pipeline` (`heavy.mjs`)

## Task 2: The scene of the fixture game

Read: design.md "Context", D4, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/trial-game` requirement "The scene of the screenshot"

Files: `nodejs/wishem/trial-game/src/scene.ts` (new), `nodejs/wishem/trial-game/src/scene.test.ts` (new), `nodejs/wishem/trial-game/src/index.ts`, `nodejs/wishem/trial-game/README.md`
Interfaces: consumes `AssetSlots`, `SlotFloor`, and `floorSlotAt` of #2664; produces `sceneOf`, `Scene`, and `ScenePiece` for Task 3

- [x] 2.1 Add `scene.test.ts` and show the failing run: the floor pieces come first with one piece for each cell at `32 c`, `32 r`; each enemy, the player, and each shield block is at the place of its entity in the start state (read with the helpers of `test-support.ts`); the replaced enemy, the two shots, the shield series, and the three lives of D4; each slot of the scene is in the manifest (scenarios "The scene agrees with the start state" and "The scene uses only slots of the manifest")
- [x] 2.2 Add `src/scene.ts` (D4) and export it from `src/index.ts`; verify each test of `trial-game` passes (`heavy.mjs`)
- [x] 2.3 Add a section on the scene of the screenshot to `trial-game/README.md`; run Prettier on each changed file, and the type check and lint of `trial-game` (`heavy.mjs`)

## Task 3: The screenshot and the contact sheets as pictures

Read: design.md "Context", D3, D9, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` requirement "The owner sees the contact sheets"

Files: `nodejs/wishem/image-trial/src/scene.ts` (new), `nodejs/wishem/image-trial/src/scene.test.ts` (new), `nodejs/wishem/image-trial/src/sheet.ts`, `nodejs/wishem/image-trial/src/sheet.test.ts`
Interfaces: consumes `sceneOf` and `Scene` of Task 2; produces `drawScreenshot`, `sceneSlots`, and `writeContactSheets` for Task 4, Task 5, and Task 6

- [x] 3.1 Add tests with synthetic one-colour pictures and show the failing run: in `scene.test.ts`, step 3 of "The test guide", a piece with half alpha is blended on the floor, a piece over the edge of the stage is cut, a slot with no picture draws nothing, and `sceneSlots` gives each slot one time; in `sheet.test.ts`, a cell on the `floor-base` ground, a black cell with no `floor-base`, the strip of an animation at scale 2 with the gap, no strip for an animation with a missing frame, the files of `writeContactSheets` with mode 0600, and `screenshot.png` equal to `drawScreenshot` of the same files
- [x] 3.2 Add `src/scene.ts` and change `src/sheet.ts` (D3, D9; no `background`); verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 3.3 Run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Task 4: The judges of trial 2 in the final check and the submit

Read: design.md "Context", D5, D6, D7, D8, "Interfaces", "Examples", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-submit` requirements "The final check", "The result for the designer", "The record of a submit", "The animation judge", "The screenshot judge", "The thresholds of the judges"; spec `wishem/asset-trial/image-trial-run` requirement "The run configuration"

Files: `nodejs/wishem/image-trial/src/config.ts`, `nodejs/wishem/image-trial/src/final-check.ts`, `nodejs/wishem/image-trial/src/final-check.test.ts`, `nodejs/wishem/image-trial/src/submit.ts`, `nodejs/wishem/image-trial/src/submit.test.ts`, `nodejs/wishem/image-trial/src/run.test.ts`, `nodejs/wishem/image-trial/src/evaluate.ts` (only the thresholds check), `nodejs/wishem/image-trial/src/baseline.ts` (only the thresholds check), the test files of `image-trial` whose fixtures have `thresholds` (only the two new keys), `nodejs/wishem/image-trial/run-config.example.json`, `nodejs/wishem/image-trial/src/examples.test.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes the judges of Task 1 and `drawScreenshot` and `sceneSlots` of Task 3; produces `AnimationResult`, `ScreenshotResult`, `SubmitResult.animations`, `SubmitResult.screenshot`, the four thresholds, and `gateOnlySlots` with each slot that the run has not, for Task 5 and Task 6

- [x] 4.1 Add tests and show the failing run: in `run.test.ts` or the config tests, a configuration with no `thresholds.animation` (scenario "A configuration of trial 1"); in `final-check.test.ts`, the order of the judge calls of D6, the animations of a run of all slots, no animation judge for a frame that is not in the run, the screenshot judge with the pictures of the gate files, an advisory screenshot, the pass rule with a failed animation and a failed screenshot, `no-result` for a problem of each new judge, `j3`, and step 4 of "The test guide"; in `submit.test.ts`, step 5 of "The test guide", the lines of D7 (scenarios "The score of an animation", "A screenshot of all slots", "A screenshot of a dry run"), a `null` threshold, and the record (scenario "The judges in the record")
- [x] 4.2 Change `config.ts` (D8), `final-check.ts` (D5, D6), and `formatResult` of `submit.ts` (D7); change the thresholds check of `submit.ts`, `evaluate.ts`, and `baseline.ts`; add the two keys to each test fixture that has `thresholds`; verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 4.3 Change `run-config.example.json` and `examples.test.ts` (the four thresholds); change the README sections of the run configuration, "submit", the output, and "The record of a submit"; run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Task 5: The sheets and the rows of the evaluation and of the baseline

Read: design.md D9, D10, "Interfaces", "Rules of the tests"; spec `wishem/asset-trial/image-trial-measures` requirements "The evaluation of a run", "The baseline arm", "The compare of a run with its baseline", "The owner sees the contact sheets"

Files: `nodejs/wishem/image-trial/src/evaluate.ts`, `nodejs/wishem/image-trial/src/evaluate.test.ts`, `nodejs/wishem/image-trial/src/baseline.ts`, `nodejs/wishem/image-trial/src/baseline.test.ts`, `nodejs/wishem/image-trial/src/compare-baseline.ts`, `nodejs/wishem/image-trial/src/compare.test.ts`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/docs/architecture/README.md`
Interfaces: consumes `writeContactSheets` of Task 3 and `SubmitResult.animations` and `SubmitResult.screenshot` of Task 4

- [ ] 5.1 Add tests and show the failing run: in `evaluate.test.ts`, the section `## Animations and screenshot` (scenario "The judges of trial 2 in the report"), the files of scenario "The sheets of an evaluation", and `screenshot.png` equal to the image of the recorded screenshot request (scenario "The screenshot is the picture of the judge"); in `baseline.test.ts`, the contact sheets in `private/baseline/`; in `compare.test.ts`, the rows of each animation and of the screenshot (scenario "The run against the baseline")
- [ ] 5.2 Change `evaluate.ts` (D9, D10; `writeContactSheets` in place of `drawSheets`), `baseline.ts` (`writeContactSheets`), and `compare-baseline.ts` (D10); verify each test of `image-trial` passes (`heavy.mjs`)
- [ ] 5.3 Change the README sections of `evaluate`, `baseline`, and `compare` (the files of the sheets, the new rows); in `docs/architecture/README.md`, add `animation-<name>.png`, `screenshot.png`, `baseline/` (the sheets), and `calibration/<label>/` to the row "Image trial run folder" and to the file list of the prose of the image trial harness (`render.mjs` and the alt text need no edit); run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Task 6: The calibration of the two new thresholds

Read: design.md D9, D11, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` requirements "The calibration of the thresholds", "The owner sees the contact sheets"

Files: `nodejs/wishem/image-trial/src/calibrate.ts`, `nodejs/wishem/image-trial/src/calibrate.test.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `judgeAnimation` and `judgeScreenshot` of Task 1 and `drawScreenshot`, `sceneSlots`, and `writeContactSheets` of Task 3; produces `Calibration.animation`, `Calibration.screenshot`, and the lines of `formatCalibration`

- [ ] 6.1 Add tests with synthetic pictures and the fake model call (`ModelCall`) of the existing tests, and show the failing run: the scenarios "The thresholds of the animations and the screenshot", "No full set for the set threshold", "A label with no full animation", and "The sheets of a calibration"; the label lines and the last line of "Examples"; no write to a configuration
- [ ] 6.2 Change `calibrate.ts` and `formatCalibration` (D11); verify each test of `image-trial` passes (`heavy.mjs`)
- [ ] 6.3 Change the section of `calibrate` in `image-trial/README.md` (the new scores, the two thresholds, the sheets of each label); run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`); do step 6 of "The test guide"

## Workflow follow-up

- Add one changeset for each distinct change: `@thrashplay/wishem-image-pipeline` minor (the animation judge, the screenshot judge, four fixed texts, `j3`), `@thrashplay/wishem-trial-game` minor (the scene of the screenshot), `@thrashplay/wishem-image-trial` major (the thresholds `animation` and `screenshot` are required; the final check judges each animation and the screenshot), `@thrashplay/wishem-image-trial` minor (the contact sheets and the calibration of the two thresholds), and `@thrashplay/wishem-workbench-app` patch (its model service accepts the two new fixed texts).
- Step 7 of "The test guide" is the work of #2671.
- Archive the change after the final review.
