# Design

## Context

See proposal.md, "Why". The numbers of the game are in `project/product/scripts/rules.ts` (`STAGE`, `TOP`, `PLAYER`, `PLAYER_SHOT`, `ENEMY_SHOT`, `ENEMY`, `BLOCK`, `FORMATION`). The positions of the shield blocks and the start values are in `project/product/model/state.json`. The 12 kept play-tests in `project/product/tests/` hold positions and tick counts. `src/asset-slots.test.ts`, `src/art-swap.test.ts`, `src/views.test.ts`, and `src/play-tests.test.ts` check the fixture. `art-judge/src/inputs.test.ts` reads the manifest of the fixture (`background` 448 x 512).

## Goals / Non-Goals

Goals: the sizes of trial 1; the same game.

Non-goals: a second size set for the earlier trials (they stay reproducible from the commits of their pins); new art.

## Decisions

### D1: The numbers (the builder's call of the trial design)

The factor is 4/3, rounded to a multiple of 2 or 4:

| Name          | Before                                                  | After                                                   |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------- |
| `STAGE`       | 448 x 512                                               | 608 x 688                                               |
| `TOP`         | 32                                                      | 40                                                      |
| `PLAYER`      | 48 x 48, speed 8, minX 16, maxX 384, startX 200         | 64 x 64, speed 10, minX 20, maxX 524, startX 272        |
| `PLAYER_SHOT` | 4 x 16, speed 16                                        | 6 x 20, speed 20                                        |
| `ENEMY_SHOT`  | 8 x 16, speed 8                                         | 10 x 20, speed 10                                       |
| `ENEMY`       | 48 x 48, spacing 56                                     | 64 x 64, spacing 76                                     |
| `BLOCK`       | 16 x 16                                                 | 20 x 20                                                 |
| `FORMATION`   | startX 32, startY 48, step 4, drop 16, minX 8, maxX 440 | startX 44, startY 64, step 4, drop 20, minX 8, maxX 600 |

The shield blocks keep their layout (3 shields of 6 blocks) with the new block size; the implementer moves the shields so that they have the same place relative to the stage. `lives-icon` is 32 x 32. The `explosion` is 64 x 64.

### D2: The placeholders

Each placeholder stays a filled rectangle of one colour at the new size, made the same way as before. `enemy-a-2`, `shield-block-2`, and `shield-block-3` stay copies.

### D3: The play-tests

The rule text of each play-test does not change. Its positions and tick counts change to the new numbers. A play-test that needs a different count of ticks says so in its new numbers only.

## Examples

`wishem test <copy>` after the change: `12 play-tests: 12 passed`.

## Failure Modes

No network and no multi-step write.

## Package Impact

| Package                         | Published | Bump  | Why                                   |
| ------------------------------- | --------- | ----- | ------------------------------------- |
| `@thrashplay/wishem-trial-game` | private   | minor | New slot sizes and stage.             |
| `@thrashplay/wishem-art-judge`  | private   | patch | Tests that read the fixture manifest. |

## Rules of the tests

- Run the tests of `trial-game` and `art-judge` through `heavy.mjs`.
- Each changed play-test is first run against the old numbers to see it fail at the new sizes, then corrected.

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-trial-game test` passes (12 play-tests).
2. `fresh-copy <dir>`, then `wishem workbench <dir>`, press `Run`. Result: the stage is 608 x 688, the formation steps to an edge, moves down, and turns, and no enemy leaves the stage.
3. `fresh-copy <dir2> --art <folder>` with a PNG of 48 x 48 for `enemy-a`. Result: `fresh-copy: ... is 48 x 48 pixels, and the slot enemy-a is 64 x 64 pixels`.

Step 1 is automated; steps 2 and 3 are covered by `play-tests.test.ts`, `views.test.ts`, and `fresh-copy.test.ts`.

## Risks / Trade-offs

- [A designer of an earlier trial reruns it on the new fixture] → The run reports name the pin commit; an earlier trial runs from its commit.
- [The image service makes sides from 32 to 400, a multiple of 4, with an area of at most 65,536 (`stages/generate-requests.ts`)] → The image service cannot make `player-shot`, `enemy-shot`, `shield-block` 1-3 (a side below 32) or `background` (sides above 400, area above 65,536) at slot size. The Pipeline crops or pads. Wishem has no built-in scale stage; the designer reaches these slots with a wished stage that scales its input, which the made-in-Wishem check allows. The designer brief does not tell this; the reviewer records the designer's way as a finding of the trial.
- [#1931: the example generator does not follow the size rules] → Not fixed here; see the size gap above.

## Migration Plan

None.
