---
issue: https://github.com/twin-digital/opus/issues/2507
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Image trial 1 uses sprites of 64 x 64 pixels for the player and the enemies. The fixture game `@thrashplay/wishem-trial-game` has 48 x 48 pixels, so the art of the trial does not fit. The other slots, the formation, and the stage must scale with the sprites, and the game must still pass its play tests.

## What Changes

- The slots `player-ship`, `enemy-a`, `enemy-a-2`, `enemy-b`, `enemy-c`, and `explosion` become 64 x 64 pixels; `player-shot` 6 x 20; `enemy-shot` 10 x 20; `shield-block`, `shield-block-2`, and `shield-block-3` 20 x 20; `lives-icon` 32 x 32; `background` 608 x 688 (the new stage).
- The numbers of the game (`rules.ts`), the positions of the entities, the placeholder pictures, the manifest, the model, and the kept play-tests change to fit. The slot names and the rules of the game stay.
- The tests of other packages that read the manifest of the fixture change their expected sizes.

## Capabilities

### New Capabilities

- `wishem/asset-trial/trial-game`: the slots, the stage, and the play tests of the fixture game.

### Modified Capabilities

None.

## Impact

`nodejs/wishem/trial-game` (project, scripts, tests, README) and the tests of `nodejs/wishem/art-judge` that read the manifest of the fixture.
