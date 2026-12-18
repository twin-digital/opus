---
issue: https://github.com/twin-digital/opus/issues/2664
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Image trial 2 tests art that moves and art that tiles. The fixture game `@thrashplay/wishem-trial-game` has one picture for each enemy (two for the top row), one picture for the explosion, and one background picture of the full stage. The designer of trial 2 must make four-frame animations for the three enemies and the explosion, and a floor of 12 tiles in a fixed layout with one predefined patch. The checks (#2665), the judge (#2666), and the baseline (#2667) of trial 2 must know which slots are the frames of one animation and where each tile is on the stage.

## What Changes

- Each enemy row and the explosion get four frames: `enemy-a` to `enemy-a-4`, `enemy-b` to `enemy-b-4`, `enemy-c` to `enemy-c-4`, and `explosion` to `explosion-4`. The enemies show the next frame at each step of the formation, and loop. The explosion shows each frame for 2 ticks, one time.
- A tiled floor of 32 x 32 pixel tiles covers the stage. It has 12 tile slots: 2 base tiles, 2 patch tiles, 4 edge tiles, and 4 corner tiles. The layout is fixed, and one 4 x 4 tile patch is at a fixed place.
- **BREAKING** (private fixture): the slot `background` is removed. The floor takes its place.
- Each new slot has a placeholder: a filled rectangle of one colour. A later frame starts as a copy of the first frame, and each patch tile starts as a copy of `floor-patch`.
- The manifest `asset-slots.json` gets two keys: `animations` (the ordered frames of each animation) and `floor` (the tile size, the layout, and the patch).
- The kept play-tests check the four enemy frames and the four explosion frames.
- The art judge fixtures, which are a copy of the manifest, change with it.
- `run-config.example.json` of `@thrashplay/wishem-image-trial` gets the slot groups of the new fixture.

## Capabilities

### New Capabilities

- `wishem/asset-trial/trial-game`: the fixture game of the trials: its art slots and their sizes, its animations, its tiled floor, its placeholders, its manifest, and its kept play-tests.

### Modified Capabilities

- `wishem/asset-trial/image-trial-procedure`: the example configuration holds one slot group for each animation, one for the shield blocks, and one for the floor (a new requirement).

## Impact

- `nodejs/wishem/trial-game`: the project (manifest, model, scripts, views, placeholder PNG files, kept play-tests, `README.txt`), `src/index.ts` (the manifest types), the tests, and `README.md`.
- `nodejs/wishem/art-judge`: `fixtures/asset-slots.json`, `fixtures/brief.json`, and `src/cli.test.ts` (the slot count).
- `nodejs/wishem/image-trial`: `run-config.example.json`, `src/examples.test.ts`, and `README.md`.
- No package is added or removed. No change at the C4 context or container level, and no new store.
