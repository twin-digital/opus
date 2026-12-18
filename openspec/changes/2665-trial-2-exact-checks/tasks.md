# Tasks

The apply starts after the change of #2664 merges: each task reads `animations` and `floor` of the manifest.

## Task 1: The four new checks of the image pipeline

Read: design.md "Context", D3, D4, D5, D6, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-submit` requirements "The frames gate", "The growth gate", "The seams gate", "The contrast gate"

Files: `nodejs/wishem/image-pipeline/stages/image-checks.ts`, `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/src/image-checks.test.ts`, `nodejs/wishem/image-pipeline/src/index.ts` (only when `SeamPair` must be exported there), `nodejs/wishem/image-pipeline/README.md`
Interfaces: produces `Checks.frames`, `Checks.growth`, `Checks.seams`, `Checks.contrast`, and `SeamPair` (exported from `./node`) for Task 2 and Task 4. `Checks.pair` stays in this task; Task 2 removes it.

- [x] 1.1 Add tests to `image-checks.test.ts` with synthetic pictures and show the failing run: `frames` (a pass; a step under `differMin`; a step over `differMax`; the loop step with `loop: true` and no loop step with `loop: false`; frames of two sizes; a value equal to a limit passes), `growth` (a pass; a frame with an equal area; a frame with no opaque pixel gives area 0; the measures `area.<frame>`), `seams` (one-colour tiles give `ratio` 0 and `pairs`; a black right column fails with the pair and `right`; a `below` pair; a tile of the wrong size; a ratio equal to `ratio` passes), `contrast` (a pass; a fail that names the ground; no opaque pixel; the lightness of black 0, white 100, and three other colours to two decimals)
- [x] 1.2 Add the four checks and `SeamPair` to `stages/image-checks.ts` and to `Checks` of `src/node.ts` (D3 to D6, with the defaults of D9); verify each test of `image-pipeline` passes (`heavy.mjs`)
- [x] 1.3 Change the README row of `loadChecks()` to name the checks; run Prettier on each changed file, and the type check and lint of `image-pipeline` (`heavy.mjs`)

## Task 2: The gates of trial 2 in the final check

Read: design.md "Context", D2, D5, D7, D8, D9, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-submit` requirements "The final check", "The made-in-Wishem check", "The frames gate", "The growth gate", "The seams gate", "The contrast gate"

Files: `nodejs/wishem/image-trial/src/final-check.ts`, `nodejs/wishem/image-trial/src/final-check.test.ts`, `nodejs/wishem/image-trial/src/final-check.made.test.ts`, `nodejs/wishem/image-trial/src/made.test.ts`, `nodejs/wishem/image-trial/src/made-fixture.ts`, `nodejs/wishem/image-trial/src/submit.ts` (only the `gateOnlySlots` call), `nodejs/wishem/image-trial/src/submit.test.ts` (only step 4), `nodejs/wishem/image-trial/src/baseline.ts`, `nodejs/wishem/image-trial/src/baseline.test.ts`, `nodejs/wishem/image-trial/src/evaluate.ts`, `nodejs/wishem/image-trial/src/evaluate.test.ts`, `nodejs/wishem/image-trial/run-config.example.json`, `nodejs/wishem/image-trial/src/examples.test.ts`, `nodejs/wishem/image-pipeline/stages/image-checks.ts`, `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/src/image-checks.test.ts`, `nodejs/wishem/image-pipeline/README.md`
Interfaces: consumes the checks of Task 1, `AssetSlots.animations`, `AssetSlots.floor`, and `SlotFloor` of #2664; produces `SetGate` (with `on`), `seamPairs`, `finalCheckGates`, and `gateOnlySlots(runSlots, manifest)` for Task 3 and Task 4

- [x] 2.1 Add tests and show the failing run: in `final-check.test.ts`, the gates of a slot of D7 (scenarios "A floor tile" and "A floor tile with a transparent pixel"), the set gates of D8 in order with `on` and members, `seamPairs` of a 3 x 2 layout, the gate set of D9 (scenario "A gate set of trial 1"), and steps 2 and 3 of "The test guide"; in `submit.test.ts`, step 4 of "The test guide" (scenarios "The gate files of a dry run" and "A dry run of two slots"); in `baseline.test.ts` and `evaluate.test.ts`, the gate files of the manifest; in `made.test.ts` or `final-check.made.test.ts`, the scenarios "A frame that follows the pipeline of the first frame", "A floor tile cut from a sheet", and "A floor tile drawn by code"
- [x] 2.2 Change `final-check.ts` (D7, D8, D9: `slotChecks`, `setChecks` with members, `SetGate`, `seamPairs`, `finalCheckGates`, `gateOnlySlots(runSlots, manifest)`, `KNOWN_CHECKS`, `REQUIRED_CHECKS`); pass the manifest to `gateOnlySlots` in `submit.ts`, `baseline.ts`, and `evaluate.ts`; remove `pair` from `image-checks.ts`, `Checks` of `node.ts`, and its tests; verify each test of `image-pipeline` and of `image-trial` passes (`heavy.mjs`, one package for each command)
- [x] 2.3 Change `run-config.example.json` (the gate set of D9 with its defaults) and `examples.test.ts`; change the README row of `loadChecks()`; verify each test of `image-trial` passes; run Prettier on each changed file, and the type check and lint of `image-pipeline` and `image-trial` (`heavy.mjs`)

## Task 3: The line of a failed set gate

Read: design.md "Context", D8, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-submit` requirements "The result for the designer", "The line of a failed set gate"

Files: `nodejs/wishem/image-trial/src/submit.ts`, `nodejs/wishem/image-trial/src/submit.test.ts`, `nodejs/wishem/image-trial/src/compare-baseline.ts` (only when the type of `setGates` needs it), `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `SetGate` (with `on`) and `gateOnlySlots` of Task 2; produces `formatResult` with the line of `on`, and no `ATTACHED`

- [x] 3.1 Add tests to `submit.test.ts` and show the failing run: the scenarios "A failed seam", "A failed frames gate", "A failed set gate of a slot that is not in the run", and "A failed advisory gate"
- [x] 3.2 Change `formatResult` of `submit.ts` (D8): a failed set gate on the line of `on` when `on` is a slot of the run, else on the line `set`; remove `ATTACHED`; verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 3.3 Change `image-trial/README.md` ("submit" step 4, the output, "The record of a submit": the gates of trial 2, the gate files, `on`, and no `pair`); run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Task 4: The calibration proposes the gate settings

Read: design.md D10, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` requirements "The calibration of the thresholds", "The calibration proposes the gate settings", "The calibration proposes a number for each gate setting"

Files: `nodejs/wishem/image-trial/src/calibrate.ts`, `nodejs/wishem/image-trial/src/calibrate.test.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `finalCheckGates` of Task 2 and `readAssetSlots`; produces `Calibration.gates`, `GateProposal`, `GateRange`, and the `gate` lines of `formatCalibration`

- [x] 4.1 Add tests to `calibrate.test.ts` with synthetic pictures and the fake model command of the existing tests, and show the failing run: the ranges of each label in `calibration.json`, a lower limit rounded down (scenario "The proposal of a lower limit"), an upper limit rounded up (scenario "The proposal of an upper limit"), a gate with no full set (scenario "A gate with no full set of good pictures"), the order of the lines of D10 before the last line, and no write to a configuration
- [x] 4.2 Change `calibrate.ts` and `formatCalibration` (D10); verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 4.3 Change the section of `calibrate` in `image-trial/README.md` (the gate lines, `gates` of `calibration.json`, the owner approves the numbers); run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`); do step 5 of "The test guide"

## Workflow follow-up

- Add one changeset for each distinct change: `@thrashplay/wishem-image-pipeline` minor (the checks `frames`, `growth`, `seams`, and `contrast`), `@thrashplay/wishem-image-pipeline` major (the check `pair` is removed), `@thrashplay/wishem-image-trial` major (the final check runs the gates of trial 2 and refuses a gate set with `pair`), and `@thrashplay/wishem-image-trial` minor (`calibrate` proposes the gate settings).
- The owner step of "The test guide" is the work of #2671.
- Archive the change after the final review.
