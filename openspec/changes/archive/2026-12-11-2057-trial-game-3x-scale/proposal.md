---
issue: https://github.com/twin-digital/opus/issues/2057
milestone: https://github.com/twin-digital/opus/milestone/51
---

# Proposal

## Why

The asset designer trial uses the fixture game of #2002. Its sprites are 16 x 16 pixels. At that size, the art has almost one correct answer, and the style of a designer has no effect. The owner approved a 3x scale of the art on 2026-12-11.

## What Changes

- The manifest `asset-slots.json` of `@thrashplay/wishem-trial-game` gives the new slot sizes: 48 x 48 for `player-ship`, `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`; 4 x 16 for `player-shot`; 8 x 16 for `enemy-shot`; 16 x 16 for `shield-block`; 24 x 24 for `lives-icon`; 448 x 512 for `background`.
- Each placeholder PNG file is a new filled rectangle of the new size, in the colour of its slot.
- The stage is 448 x 512 pixels of the art. The view draws one pixel of the art as one screen pixel, so the stage stays 448 x 512 screen pixels.
- The positions, the speeds, the formation, the hit boxes, the shields, the score text, and the lives row change with the art. A wave takes the same number of ticks as before.
- The nine kept play-tests, the tests of the package, the package guide, and `project/README.txt` give the new sizes.
- The example manifest `fixtures/asset-slots.json` of `@thrashplay/wishem-art-judge` and its tests give the new sizes. The guide section "Judge the trial game" shows the output of a run on the new placeholder set.
- The shot slots stay rectangular. The image service makes no image with a side below 32 that is not square. The slots `player-shot` (4 x 16), `enemy-shot` (8 x 16), `shield-block` (16 x 16), `lives-icon` (24 x 24), and `background` (448 x 512) are outside the image service limits of `nodejs/wishem/agent/guide/pixellab.md` "Decisions" (sides 32 to 400). The trial records each of these slots as a finding.

## Capabilities

### New Capabilities

None. No spec names the fixture game.

### Modified Capabilities

None. The art judge reads each size from the manifest. The requirements of `wishem/asset-trial/art-judge` do not change.

## Impact

- `nodejs/wishem/trial-game/`: the manifest, the PNG files, `product/model/state.json`, the scripts, the views, the kept play-tests, the tests, `README.md`, `project/README.txt`.
- `nodejs/wishem/art-judge/`: `fixtures/asset-slots.json`, `src/inputs.test.ts` and each other test that names a size of the fixture, `README.md`.
- No package of the installed workbench changes. No public API changes.
