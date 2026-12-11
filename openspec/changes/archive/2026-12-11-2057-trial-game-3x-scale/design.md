# Design

## Context

See proposal.md "Why". The game of `nodejs/wishem/trial-game/project/` keeps its numbers in `product/scripts/rules.ts` (stage, player, shots, enemy, block, formation) and in `product/views/react/picture.tsx` (`SCALE`, `STAGE`). Each view gives the size of its slot as a fixed number. `product/model/state.json` holds the start place of each piece and the `sha256-<hex>` hash of each PNG file. The nine kept play-tests in `product/tests/` set and expect values in pixels of the stage.

The art judge reads each slot size from the manifest that it gets (`readManifest` in `art-judge/src/inputs.ts`). Its fixed sizes are in the example manifest `art-judge/fixtures/asset-slots.json`, in `src/inputs.test.ts` and `src/cli.test.ts`, and in the contact sheet `src/sheet.ts` (`CELL` 72, `SPRITE_MAX` 64, `FACTOR_MAX` 4, one factor for each sprite).

## Goals / Non-Goals

**Goals:**

- The slot sizes of the issue, and placeholder art at those sizes.
- The game plays as before: the same rules, the same ticks for a pass of the formation, the same number of drops to the row of the player.

**Non-Goals:**

- Square shots. The shot slots stay 4 x 16 and 8 x 16.
- A change of the measures of the art judge, other than the factor of the contact sheet (D7), or of the brief `fixtures/brief.json`.
- A tool or script that writes placeholder art. A one-off script of the implementer writes the PNG files.

## Decisions

### D1 The stage and the screen

- `STAGE` is `{ width: 448, height: 512 }` in `rules.ts` and in `picture.tsx`.
- `SCALE` in `picture.tsx` is 1. The stage stays 448 x 512 screen pixels, as now.
- The text of `Game.tsx` keeps its screen size: `fontSize` 16, `lineHeight` `32px`, the score at `left` 16, `GAME OVER` at `top` 224 with `fontSize` 32.
- `TOP` (the band of the score and the lives) is 32.

### D2 The numbers of the game

Positions and speeds are 2 times the old values (the stage factor, 224 to 448). Sizes are the slot sizes. The formation is the exception, because an enemy is now 1.5 times wider relative to the stage.

| Constant (`rules.ts`) | New value                                                                              |
| --------------------- | -------------------------------------------------------------------------------------- |
| `PLAYER`              | `{ width: 48, height: 48, speed: 8, minX: 16, maxX: 384, startX: 200 }`; start `y` 448 |
| `PLAYER_SHOT`         | `{ width: 4, height: 16, speed: 16 }`                                                  |
| `ENEMY_SHOT`          | `{ width: 8, height: 16, speed: 8, chance: 0.015 }`                                    |
| `ENEMY`               | `{ width: 48, height: 48, spacing: 56 }`                                               |
| `BLOCK`               | `{ width: 16, height: 16 }`                                                            |
| `FORMATION`           | `{ startX: 32, startY: 48, step: 4, drop: 16, minX: 8, maxX: 440 }`                    |
| `EXPLOSION_TICKS`     | 6 (no change)                                                                          |

- Spacing 56 keeps a gap of 8 between two enemies. Seven columns are 384 wide.
- Step 4 gives 6 steps to each edge from the start, as before (32 to 8 on the left; 416 to 440 on the right). So a pass takes the same ticks as before.
- `startY` 48 puts the bottom of the formation at 208. With drop 16, the formation reaches the row of the player (448) after 15 drops, and the top of the shields (376) after 10.5 drops, as before.
- `stepTicks` does not change.
- Each other formula of the scripts reads these constants, for example the place of a new shot (`(PLAYER.width - PLAYER_SHOT.width) / 2`). Do not change a formula.

### D3 The start state

`product/model/state.json`:

- The player: `x` 200, `y` 448.
- The formation: `x` 32, `y` 48.
- Enemy of column `c` and row `r`: `x` = 32 + 56 c, `y` = 48 + 56 r.
- The shield blocks: each old `x` and `y` times 2. The `x` values are 76, 92, 108; 200, 216, 232; 324, 340, 356. The `y` values are 376 and 392.
- Each image asset: the hash `sha256-<hex>` of the bytes of its new PNG file.
- No ID changes.

### D4 The views

- Each view draws its slot at the slot size of the manifest: `Player`, `Enemy`, `Explosion` 48 x 48; `PlayerShot` 4 x 16; `EnemyShot` 8 x 16; `ShieldBlock` 16 x 16; the background 448 x 512.
- The lives row: icon `index` at `x` = 408 - 32 index, `y` 4, 24 x 24. The first icons are at 408, 376, 344.
- Update the size words of each view comment and doc comment.

### D5 The placeholder art

- Each PNG file is an opaque RGBA rectangle of the slot size in one colour. Keep the colour of the slot of the old file. So each slot keeps a colour of its own.
- Write the files with `encode` of `fast-png` in a one-off script. Do not keep the script in the repository.
- Put the hash of each new file in `state.json` (D3). `src/art-swap.test.ts` checks the hashes.

### D6 The kept play-tests

- Each play-test keeps its `rule`, its steps, and its expectations. Only the numbers change.
- Compute each number from the new constants (D2) and the start state (D3). Do not only multiply by 2: a value that comes from the enemy size, the spacing, or the formation start has a different factor.
- Update the `rule` text where it names a number, for example "moves up 8 pixels" becomes "moves up 16 pixels", and "4 pixels" of `move` becomes "8 pixels".

### D7 The art judge

- `fixtures/asset-slots.json` is a copy of the new trial manifest.
- `src/inputs.test.ts` expects 48 x 48 for `player-ship` and 448 x 512 for `background`.
- Run all tests of the package. Correct each other expectation that comes from a fixture size. Change no measure.
- `renderSheet` uses one factor for all sprites of a set: the largest whole factor up to 4 at which the largest sprite fits in 64 pixels. For the trial set the factor is 1. Update `src/sheet.test.ts` (a test of a set with a 48 x 48 sprite and a 16 x 16 sprite: both have factor 1) and the line about `sheet.png` in `README.md`. The requirement "The contact sheet" does not change. `SPRITE_FACTOR` 8 of `absolute.ts` stays.
- The section "Judge the trial game" of `README.md` shows the output of each command of steps 1 to 5, run again on a fresh copy of the new game, with the new fixture manifest.
- A test in `src/cli.test.ts` measures the placeholder set of the trial game and keeps `fixtures/asset-slots.json` equal to the trial manifest.

## Package Impact

| Package                         | Published or private | Bump  | Why                                 |
| ------------------------------- | -------------------- | ----- | ----------------------------------- |
| `@thrashplay/wishem-trial-game` | private              | minor | New slot sizes, new art, new stage. |
| `@thrashplay/wishem-art-judge`  | private              | patch | The example manifest and its tests. |

## The test guide

The users are the agents of the trial. Run each step from the root of the repository.

1. Run `pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /tmp/t2057/copy`. Expected: the command prints `/tmp/t2057/copy`. The file `asset-slots.json` of the copy lists `player-ship` with `"width": 48` and `"height": 48`.
2. Run `node --input-type=module -e "import {readFileSync, readdirSync} from 'node:fs'; const d = '/tmp/t2057/copy/product/model/assets'; for (const f of readdirSync(d).sort()) { const b = readFileSync(d + '/' + f); console.log(f, b.readUInt32BE(16) + ' x ' + b.readUInt32BE(20)) }"`. Expected: each file has the size of its slot, for example `background.png 448 x 512` and `player-shot.png 4 x 16`.
3. Run `node nodejs/wishem/command/bin/wishem.js test --product /tmp/t2057/copy/product/model --product-scripts /tmp/t2057/copy/product/scripts --tests /tmp/t2057/copy/product/tests` from the root of the repository, after `pnpm --filter '@thrashplay/wishem...' build`. Expected: the nine kept play-tests pass.
4. Run `measure` of the art judge on the copy:

   ```
   $ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /tmp/t2057/copy/product/model/assets --manifest /tmp/t2057/copy/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --out /tmp/t2057/measure
   floors fail (palette: 10 slots) · H <value> · judge <id>
   wrote /tmp/t2057/measure/result.json and /tmp/t2057/measure/sheet.png
   ```

   Expected: in `result.json`, the `size` of each slot has `width` and `height` equal to `expected`, for example `{ "width": 48, "height": 48, "expected": { "width": 48, "height": 48 } }` for `player-ship`.

5. Start the workbench on the copy, press `Run`, select the stage, and play with the arrow keys and Space. Use a window of 2600 x 1600 pixels or more: the workbench scales the stage down to fit a smaller window. Expected: the stage is 448 x 512 screen pixels. The ship moves, a shot rises, a shot removes an enemy and a shield block, and the formation steps and drops.
6. Save a PNG file of 48 x 48 in a new colour over `product/model/assets/enemy-b.png` of the copy while the workbench runs. Expected: only the enemies of the middle row change.

## Risks / Trade-offs

- Step 4 moves the formation 4 screen pixels at a step, half of the old screen distance. In return, a pass takes the same ticks as before.
- `nodejs/wishem/trial-game/README.md` also gets a new section in #2059. The two changes edit different sections.
