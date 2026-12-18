---
issue: https://github.com/twin-digital/opus/issues/2666
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Image trial 2 tests art that moves and art that tiles (#2664). The judge of an image trial scores each picture and the set. It does not see the frames of an animation as one creature, and it does not see the art in the game: a floor of 418 tiles with the sprites on it. Two pictures that each pass can still give an animation that jumps, or a sprite that the player cannot see on the floor. The owner also needs to see the pictures that the judge saw, to approve the thresholds and to review a run. The sheet of the owner draws each slot on the slot `background`, and #2664 removes that slot.

## What Changes

- The judge of the image pipeline gets two new kinds of call, each with its own fixed system text:
  - The animation judge scores the frames of one animation as one creature. It sees each frame in the order of play, with the play of the animation (loop or one time, and the frame time).
  - The screenshot judge scores one screenshot of the game: the stage at a fixed moment of play, with the floor and each sprite at its place in the game.
- The judge version becomes `j3`.
- The fixture game `@thrashplay/wishem-trial-game` gets the scene of the screenshot: the place and the slot of each piece at the fixed moment. A test checks it against the start state of the game.
- The final check of a submit adds:
  - one animation judge for each animation whose frames are all slots of the run. It passes when the score is at least `thresholds.animation`, and it is on the line of the first frame;
  - one screenshot judge. It passes when the score is at least `thresholds.screenshot`, and it has its own line `screenshot`.
- A submit freezes each slot of the manifest. The slots that the run does not have are drawn in the screenshot only. A screenshot that holds a slot that is not in the run is advisory.
- **BREAKING** (private package): the run configuration gets the thresholds `animation` and `screenshot`. A configuration with no such key is refused, and a run with a `null` threshold cannot submit.
- The owner sees the contact sheets. `evaluate`, `baseline`, and `calibrate` write the sheet of all slots on the base floor tile, one strip for each animation, and the screenshot, each the same picture that the judge saw.
- `calibrate` scores the animations and the screenshot of each label and proposes the two new thresholds. The owner approves them. The calibration run itself is #2671.
- The evaluation report and the compare with the baseline get one row for each animation and one row for the screenshot.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/image-trial-submit`: the animation judge and the screenshot judge of the final check, the frozen files of a submit, the thresholds, the lines of the result, and the record of a submit.
- `wishem/asset-trial/image-trial-measures`: the contact sheets of the owner, the rows of the report and of the compare with the baseline, and the calibration of the two new thresholds.
- `wishem/asset-trial/trial-game`: the scene of the screenshot. This capability is new in the change of #2664. This change adds one requirement to it.

## Impact

- `nodejs/wishem/image-pipeline`: `stages/judge-core.ts`, `src/node.ts` (`Judge`, `judgeFixedTexts`), the tests, and `README.md`.
- `nodejs/wishem/trial-game`: `src/scene.ts` (new), `src/index.ts`, the tests, and `README.md`.
- `nodejs/wishem/image-trial`: `src/config.ts`, `src/final-check.ts`, `src/submit.ts`, `src/sheet.ts`, `src/scene.ts` (new), `src/evaluate.ts`, `src/baseline.ts`, `src/compare-baseline.ts`, `src/calibrate.ts`, `run-config.example.json`, the tests, and `README.md`.
- `nodejs/wishem/workbench-app`: no code change. Its model service reads `judgeFixedTexts()`, so it accepts the two new fixed texts.
- The change needs the manifest keys `animations` and `floor` of #2664, and the set gates of #2665 in `final-check.ts`. Its apply starts after both changes merge.
- No package is added or removed. No change at the C4 context or container level, and no new store.
