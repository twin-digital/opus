---
issue: https://github.com/twin-digital/opus/issues/2665
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Image trial 2 tests art that moves and art that tiles (#2664). The final check of an image trial knows only the pictures of trial 1: one pair of enemy frames, one damage series, and one opaque `background`. With the fixture of trial 2, a floor tile fails `alpha` and `body`, and no gate checks the frames of an animation, the growth of the explosion, the seams of the floor, or the contrast of a sprite on the floor. Trial 2 needs exact checks for these properties, with numbers that come from calibration pictures and that the owner approves.

## What Changes

- The check functions of Wishem (`stages/image-checks.ts` of `@thrashplay/wishem-image-pipeline`, loaded with `loadChecks()`) get four new checks: `frames` (the difference of each frame from the frame before it, and from the last frame to the first frame of a loop), `growth` (the opaque area of each frame of a one-time animation grows), `seams` (the colour step at each tile edge of the floor layout against the colour steps inside the tiles), and `contrast` (the lightness of a sprite against the floor tiles). No check becomes a stage type: the in-app agent cannot offer or add a gate.
- The final check of `@thrashplay/wishem-image-trial` reads `animations` and `floor` of the manifest:
  - `alpha` with `opaque` for each floor tile, and no `body` gate for a floor tile or an explosion frame.
  - `setPalette` on all slots of the run stays the "one palette" gate. It now covers the frames and the floor tiles.
  - One `frames` set gate for each animation, one `growth` set gate for each animation that does not loop, one `seams` set gate for the floor, and one `contrast` set gate for each slot that is not a floor tile.
  - **BREAKING** (private package): the gate `pair` is removed. The `frames` gate of `enemy-a` checks the same frames. A gate set that names `pair` is refused.
  - A submit freezes each member slot of a set gate that the manifest has and the run has not. A set gate with such a member is advisory, as before.
  - The result line of a failed set gate is on the line of the slot that the gate names (`on`).
- The source of each picture stays the made-in-Wishem check, now with tests for frame slots and floor tiles. `result.json` records the endpoint of the `Generate` source of each slot.
- `calibrate` also runs the exact checks on the calibration pictures, and proposes a number for each gate setting. It writes no gate setting into a configuration. The owner approves the numbers. The calibration run itself is #2671.
- `run-config.example.json` gets the gate set of trial 2.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/image-trial-submit`: the gates of the final check for animations, the explosion, the floor, and contrast; the gate files of a submit; the source record; the line of a failed set gate.
- `wishem/asset-trial/image-trial-measures`: `calibrate` proposes the gate settings from the calibration pictures.

## Impact

- `nodejs/wishem/image-pipeline`: `stages/image-checks.ts`, `src/node.ts` (`Checks`), the tests, and `README.md`.
- `nodejs/wishem/image-trial`: `src/final-check.ts`, `src/submit.ts`, `src/baseline.ts`, `src/evaluate.ts`, `src/made.ts`, `src/calibrate.ts`, `run-config.example.json`, the tests, and `README.md`.
- The change needs the manifest keys `animations` and `floor` of #2664. Its apply starts after the change of #2664 merges.
- No package is added or removed. No change at the C4 context or container level, and no new store.
