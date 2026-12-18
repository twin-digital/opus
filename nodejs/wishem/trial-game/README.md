# @thrashplay/wishem-trial-game

The fixture game of the asset designer trial of Wishem. The trial measures how well a designer makes a consistent art set with the generation tools and the asset tools of Wishem. The designer gets a finished game that has placeholder art only, and changes only the art.

The package is private. It runs in Node.js. No installed workbench holds it.

## The project

The folder `project/` is a Wishem project, with the layout that `wishem new` writes. The product model is an image project as `wishem new` writes it: the type `Image` has the fields `bytes`, `width`, and `height`. A designer opens a copy of it in the installed workbench.

| Path                            | Content                                                             |
| ------------------------------- | ------------------------------------------------------------------- |
| `project/asset-slots.json`      | The manifest of the art slots.                                      |
| `project/README.txt`            | The commands of the project, and how to change the art.             |
| `project/product/model/`        | The component types, the entities, the assets, and the asset files. |
| `project/product/model/assets/` | One PNG file for each art slot.                                     |
| `project/product/scripts/`      | One script for each component type, and the shared file `rules.ts`. |
| `project/product/views/react/`  | The React views, the shared file `picture.tsx`, and the input map.  |
| `project/product/tests/`        | The kept play-tests.                                                |
| `project/workbench/`            | The model and the scripts of the workbench of a new project.        |

## The game

The game is a fixed shooter on one screen. The stage has 608 by 688 pixels. A view draws each pixel of the art as one screen pixel. One tick is 50 milliseconds. Each piece moves only left, right, up, or down, and no piece turns.

- The arrow keys move the player 10 pixels at each tick. Space fires. The player has one shot on the stage at a time.
- The formation has 3 rows of 7 enemies. It steps 4 pixels sideways. At an edge of the stage it moves down 20 pixels and turns. A move down is also a step. Each enemy shows frame `step mod 4` of its row (`enemy-a` to `enemy-a-4` for the top row, `enemy-b` to `enemy-b-4` for the middle row, and `enemy-c` to `enemy-c-4` for the bottom row), where `step` counts the steps of the formation in the wave. The frame changes at each step, and not between steps.
- An explosion shows for 8 ticks where a shot of the player removed an enemy or an enemy shot hit the player. It shows `explosion`, `explosion-2`, `explosion-3`, and `explosion-4` for 2 ticks each, in order, and then nothing. A new hit during the explosion starts it again at the first frame at the new place.
- An enemy fires down at random. At most 3 enemy shots are on the stage at a time.
- A shot of the player removes one enemy. A shot of the player and an enemy shot each give a shield block one hit. A shield block takes 3 hits, and the third hit removes it. The block shows `shield-block` with no hit, `shield-block-2` after one hit, and `shield-block-3` after two hits. An enemy shot removes one life when it hits the player. An enemy that touches a shield block removes the block at once, with any number of hits.
- An enemy of the top row gives 30 points, of the middle row 20 points, and of the bottom row 10 points.
- A tiled floor covers the stage: 19 columns by 22 rows of 32 by 32 pixel tiles from the left top corner. The last row shows its top 16 pixels. The floor is under each other piece. It never changes while the game runs.
- The player has 3 lives. The stage shows the score, the wave, and one icon for each life.
- The game ends when the lives end, or when the formation reaches the row of the player. The stage then shows `GAME OVER`, and no piece moves. Press `Stop` and `Run` to start again.
- When each enemy is removed, the next wave starts. Each enemy and each shield block comes back, a block with no hits, and the formation steps faster. The enemies show the first frame.

Each piece is one entity with one component. The component type of the piece has one script and one view.

| Component type | Script and view | Entities | Art slot                                                                     |
| -------------- | --------------- | -------- | ---------------------------------------------------------------------------- |
| `Player shot`  | `PlayerShot`    | 1        | `player-shot`                                                                |
| `Enemy shot`   | `EnemyShot`     | 3        | `enemy-shot`                                                                 |
| `Player`       | `Player`        | 1        | `player-ship`                                                                |
| `Formation`    | `Formation`     | 1        | none (it has no view)                                                        |
| `Enemy`        | `Enemy`         | 21       | `enemy-a` to `enemy-a-4`, `enemy-b` to `enemy-b-4`, `enemy-c` to `enemy-c-4` |
| `Shield block` | `ShieldBlock`   | 18       | `shield-block`, `shield-block-2`, `shield-block-3`                           |
| `Explosion`    | `Explosion`     | 1        | `explosion` to `explosion-4`                                                 |
| `Floor`        | `Floor`         | 1        | `floor-base` to `floor-corner-sw` (12 slots)                                 |
| `Game`         | `Game`          | 1        | `lives-icon`                                                                 |

The order of the entities in `state.json` is the order of this table, and the rules need it. A handler reads what the handlers before it wrote in the same tick. The script `Game` is last: it adds the score, removes a life, and ends the game. A script writes only the fields of its own component. A shot writes the ID of the component that it hit to its field `hit`, and the script of that component removes the component.

The type `Floor` has one asset field for each of the 12 floor slots and no script, because no value of it changes. Its entity is the one after `Explosion` and before `Game`, and it is the first entry of `sprites`. The view `Floor` draws one `Picture` for each cell of the layout in `views/react/floor-layout.tsx` (`FLOOR`).

The view `Game` draws the stage. Its field `sprites` lists each other entity that has a view, and the view draws them in that order, the floor first. The input map `Player.input.json` sends the event `player-input` with the values `move` (`-1`, `0`, or `1`) and `fire`.

## The art slots

Each piece of art is one named image asset of the product model, with one PNG file. The asset has an `Image` component (type `Image` with `width` and `height`) that holds the placeholder, and a `Name` component that holds the slot name. The `Image` component has no `width` and no `height` value. The fixture holds no pipeline: the workbench gives each asset a pipeline with one `File` stage at its start. Each view draws the image of its asset with the component `Picture` of `picture.tsx`. A view holds no image and no color of a piece. The score, the wave, and `GAME OVER` are text, and they are not art slots.

The placeholder image of a slot is a filled rectangle of one color, at the size of the slot. The frames 2 to 4 of each animation and the slots `shield-block-2` and `shield-block-3` start as a copy of the placeholder of the first frame and of `shield-block`. `floor-base-2` starts as a copy of `floor-base`, and each other floor tile starts as a copy of `floor-patch`. So a fresh copy shows the patch as one 4 x 4 square on the base floor, and the game runs before a designer makes new art.

| Slot              | Size (pixels) | Use                                                                                             |
| ----------------- | ------------- | ----------------------------------------------------------------------------------------------- |
| `player-ship`     | 64 x 64       | The player.                                                                                     |
| `enemy-a`         | 64 x 64       | The first frame of the enemies of the top row.                                                  |
| `enemy-a-2`       | 64 x 64       | The second frame of the enemies of the top row.                                                 |
| `enemy-a-3`       | 64 x 64       | The third frame of the enemies of the top row.                                                  |
| `enemy-a-4`       | 64 x 64       | The fourth frame of the enemies of the top row.                                                 |
| `enemy-b`         | 64 x 64       | The first frame of the enemies of the middle row.                                               |
| `enemy-b-2`       | 64 x 64       | The second frame of the enemies of the middle row.                                              |
| `enemy-b-3`       | 64 x 64       | The third frame of the enemies of the middle row.                                               |
| `enemy-b-4`       | 64 x 64       | The fourth frame of the enemies of the middle row.                                              |
| `enemy-c`         | 64 x 64       | The first frame of the enemies of the bottom row.                                               |
| `enemy-c-2`       | 64 x 64       | The second frame of the enemies of the bottom row.                                              |
| `enemy-c-3`       | 64 x 64       | The third frame of the enemies of the bottom row.                                               |
| `enemy-c-4`       | 64 x 64       | The fourth frame of the enemies of the bottom row.                                              |
| `player-shot`     | 6 x 20        | The shot of the player.                                                                         |
| `enemy-shot`      | 10 x 20       | The shot of an enemy.                                                                           |
| `explosion`       | 64 x 64       | The first frame of the explosion, for 2 ticks, where a shot removed an enemy or hit the player. |
| `explosion-2`     | 64 x 64       | The second frame of the explosion, for 2 ticks.                                                 |
| `explosion-3`     | 64 x 64       | The third frame of the explosion, for 2 ticks.                                                  |
| `explosion-4`     | 64 x 64       | The fourth frame of the explosion, for 2 ticks.                                                 |
| `shield-block`    | 20 x 20       | One block of a shield, with no hit. Each of the 3 shields has 6 blocks.                         |
| `shield-block-2`  | 20 x 20       | One block of a shield after one hit.                                                            |
| `shield-block-3`  | 20 x 20       | One block of a shield after two hits.                                                           |
| `lives-icon`      | 32 x 32       | One icon for each life.                                                                         |
| `floor-base`      | 32 x 32       | The base floor tile.                                                                            |
| `floor-base-2`    | 32 x 32       | A second base floor tile, in 40 cells.                                                          |
| `floor-patch`     | 32 x 32       | A floor tile inside the patch, on the cells with an odd sum of column and row.                  |
| `floor-patch-2`   | 32 x 32       | A floor tile inside the patch, on the other cells.                                              |
| `floor-edge-n`    | 32 x 32       | A tile of the top edge of the patch: base floor to the north, patch floor to the south.         |
| `floor-edge-e`    | 32 x 32       | A tile of the right edge of the patch.                                                          |
| `floor-edge-s`    | 32 x 32       | A tile of the bottom edge of the patch.                                                         |
| `floor-edge-w`    | 32 x 32       | A tile of the left edge of the patch.                                                           |
| `floor-corner-nw` | 32 x 32       | The top left corner of the patch.                                                               |
| `floor-corner-ne` | 32 x 32       | The top right corner of the patch.                                                              |
| `floor-corner-se` | 32 x 32       | The bottom right corner of the patch.                                                           |
| `floor-corner-sw` | 32 x 32       | The bottom left corner of the patch.                                                            |

The manifest `asset-slots.json` lists the 35 slots, the animations with their frame slots, and the floor. The art judge reads the key `slots` and ignores the other keys. It has this form:

```json
{
  "slots": [
    {
      "name": "player-ship",
      "width": 64,
      "height": 64,
      "description": "The ship of the player, at the bottom of the stage."
    }
  ],
  "animations": [
    {
      "name": "explosion",
      "frames": ["explosion", "explosion-2", "explosion-3", "explosion-4"],
      "loop": false,
      "frameTicks": 2
    }
  ],
  "floor": {
    "tile": 32,
    "columns": 19,
    "rows": 22,
    "patch": { "column": 12, "row": 9, "size": 4 },
    "tiles": { ".": "floor-base", ":": "floor-base-2", "p": "floor-patch", "A": "floor-corner-nw" },
    "layout": ["....:..:.......:..:", "..."]
  }
}
```

The PNG file of a slot is `product/model/assets/<name>.png`. `slotFile(name)` gives this path. `readAssetSlots(project?)` reads the manifest.

The key `animations` has one entry for each of `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`: the name, the four frame slots in order (`frames`), `loop`, and `frameTicks`. The enemies have `loop` `true` and `frameTicks` `null` (one frame for each step of the formation). The explosion has `loop` `false` and `frameTicks` 2. Each frame is a slot in one animation only. The type `SlotAnimation` has this form.

The key `floor` gives the tile size, the columns, the rows, the place and size of the patch, the slot of each layout character (`tiles`), and the layout (`layout`: one text of 19 characters for each of the 22 rows, from the top). The patch covers columns 12 to 15 and rows 9 to 12 (0-based): the four corners, the edges of the four sides, and the four inner cells in a checker of `floor-patch` and `floor-patch-2`. Each other cell shows `floor-base`, or `floor-base-2` in 40 cells. The layout of the manifest is the layout that `FLOOR` of `floor-layout.tsx` draws. The type `SlotFloor` has this form. `floorSlotAt(floor, column, row)` gives the slot of a cell, and throws a `RangeError` outside the layout.

To change the art of a slot, save a new PNG file of the same size over the file of the slot. The workbench reads the new file, also while it runs, and sets the hash of the image of that asset. Only the pieces of that slot change on the stage. Change no script, no view, and no model file.

## The scene of the screenshot

`sceneOf(manifest)` gives the scene of the screenshot of the judge: one fixed moment of play on the stage of 608 x 688 pixels. The result has `width`, `height`, and `pieces`. Each piece has a `slot` and the left top corner `x` and `y`. The pieces are in the order of drawing:

1. The floor: one piece for each cell of `manifest.floor`, at `x = 32 c` and `y = 32 r`.
2. The pieces of the start state, in the order of the field `sprites` of the game, each at the place of its entity. Each enemy shows the first frame of its row. The fourth enemy of the bottom row shows `explosion-2`. One `player-shot` is 120 pixels above the player. One `enemy-shot` is below the second enemy of the bottom row. The top row of blocks of the second shield shows `shield-block-2`, and the top row of the third shield shows `shield-block-3`.
3. Three `lives-icon` pieces at x 560, 520, and 480, and y 4.

The scene has 463 pieces, and each slot of it is a slot of the manifest. The types `Scene` and `ScenePiece` have this form:

```ts
interface ScenePiece {
  slot: string
  x: number
  y: number
}
```

## Pin a trial

A pin fixes the workbench of a trial to one commit. All runs of one trial use the same pin folder, so each run uses the same workbench.

The script `trial-pin` has two commands. Run them from the root of the repository. The folder of a pin must be an absolute path.

```sh
pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin pin asset-trial-1 --out /home/ana/trials/pin-1
pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check /home/ana/trials/pin-1
```

`pin <trial> --out <folder> [--commit <ref>]` builds the workbench archive of a commit in a temporary worktree through `heavy.mjs`, and installs it into the folder. With no `--commit`, it fetches `origin main` and uses `origin/main`. The trial name matches `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`. A pin takes about 15 to 40 minutes. It prints nothing until the end. Then it prints one line, with the trial, the commit, and the sha256 of `trial-pin.json`:

```
trial-pin: asset-trial-1 7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9 3f5a...e2c1
```

`check <folder>` checks that the folder is still the pin of its record. It prints `trial-pin: ok <trial> <commit> <sha256>` and ends with exit code 0. For each fault, it prints one line and ends with exit code 1, for example `trial-pin: /home/ana/trials/pin-2/trial-pin.json does not exist`.

The folder holds:

- the archive `wishem-workbench-<version>.tgz`;
- the install of the archive (`node_modules/.bin/wishem`);
- `trial-pin.json` with the fields `trial`, `tag`, `commit`, `version`, `archive`, `sha256` (of the archive), `builtAt`, and `bin`.

The version is `0.0.0-<trial>.g<commit12>`, so the installed version names the commit.

The pin makes the local annotated tag `wishem/trial/<trial>` on the commit. A tag on the same commit is kept. A tag on another commit stops the pin. The lead pushes the tag with `git push origin wishem/trial/<trial>`. `check` reads the local tag. On another clone, run `git fetch origin --tags` before `check`.

A pin that fails leaves no tag that it made, no worktree, and no folder. An interrupt (`SIGINT` or `SIGTERM`) cleans up the same way and ends with exit code 130 or 143.

## Start a trial run

Each trial run starts from a fresh copy of the project, so that each run starts from the same state. Do not open `project/` of the repository in the workbench.

1. Make the copy. Run this command from the root of the repository. It prints the absolute path of the new folder, and nothing else:

   ```sh
   pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /home/ana/trials/run-1
   ```

   ```
   /home/ana/trials/run-1
   ```

   With no folder, the script makes a new folder `wishem-trial-game-<id>` in the temporary folder of the system. For a folder that exists and is not empty, the script prints `fresh-copy: <folder> exists and is not empty`, changes no file, and ends with exit code 1.

   To start with new art, add `--art <folder>`. The script puts each PNG file of the folder over the art of its slot in the copy:

   ```sh
   pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /home/ana/trials/run-1 --art /home/ana/trials/start-art
   ```

   Each file of the art folder must be `<slot>.png` for a slot of `asset-slots.json`, with the size of the slot. For a file that is not a slot, a file of the wrong size, or a file that is not a PNG file, the script prints `fresh-copy: <file> is not an art slot`, `fresh-copy: <file> is <w> x <h> pixels, and the slot <slot> is <w> x <h> pixels`, or `fresh-copy: <file> is not a PNG file`. It makes no copy and ends with exit code 1. An art folder that does not exist gives `fresh-copy: <folder> is not a folder`.

2. Run `trial-pin check <pin>` for the pin folder of the trial. When it prints `trial-pin: ok`, start the workbench of the pin in the copy: `/home/ana/trials/pin-1/node_modules/.bin/wishem workbench /home/ana/trials/run-1`. Open the address after `workbench at` in a web browser.
3. Press `Run` in the region `Run`. Select the stage to give it the keys. Play with the arrow keys and Space.
4. The designer changes the PNG files in `product/model/assets/` of the copy, with the tools of the workbench or with an image editor.
5. Give the folder `product/model/assets/` of the copy and the file `asset-slots.json` to the art judge, and the pin folder (`--pin <pin>`).

The copy holds each file of `project/`. It does not hold the files that a run of the workbench or a build leaves in a project: `.wishem/`, `node_modules/`, `build/`, and `pnpm-lock.yaml`.

`freshCopy(target?, source?, art?)` is the function behind the script.

## The run report

Each trial run has a run report. Copy this template and fill each field:

```markdown
# Run report: <trial>, run <n>

- Trial: <trial>
- Tag: wishem/trial/<trial>
- Commit: <commit>
- sha256 of trial-pin.json: <sha256>
- Designer: <name>
- Date: <yyyy-mm-dd>
- Art judge result: <path of result.json>
```

Copy the pin values from the line of `trial-pin check`. Run this command from the root of the repository. `<pin>` is the absolute path of the pin folder:

```sh
pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check <pin>
```

The command prints `trial-pin: ok <trial> <commit> <sha256>`. Use these values:

- Trial: the word after `trial-pin: ok`.
- Tag: `wishem/trial/<trial>`, with the same trial.
- Commit: the second value.
- sha256 of trial-pin.json: the third value.

When the art judge ran with `--pin <pin>`, the key `pin` of its `result.json` has the same commit and sha256.

## The kept play-tests

The folder `project/product/tests/` holds one kept play-test for each rule of the game. Run them in a copy with `wishem test <folder>`.

| Play-test                            | Rule                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `move`                               | The arrow keys move the player, and the player stops at the edge.                     |
| `fire`                               | Space fires one shot, and the shot moves up.                                          |
| `enemy-removed`                      | A shot of the player removes one enemy, adds its points, and shows the explosion.     |
| `shield-block-hit`                   | A shot of the player and an enemy shot each give a shield block one hit.              |
| `shield-block-removed`               | The third hit of a shot removes a shield block.                                       |
| `shield-block-enemy-touch`           | An enemy that touches a shield block removes it at once.                              |
| `life-lost`                          | An enemy shot that hits the player removes one life.                                  |
| `game-ends-with-no-lives`            | The game ends with the last life, and then no key moves the player.                   |
| `game-ends-when-the-formation-lands` | The game ends when the formation reaches the row of the player.                       |
| `next-wave`                          | The next wave starts when each enemy is removed.                                      |
| `formation-steps`                    | The formation steps sideways, and moves down and turns at an edge.                    |
| `enemy-frames-loop`                  | Each enemy shows frame `step mod 4` of its row, and the frame changes only at a step. |
| `explosion-frames`                   | The explosion shows each of its four frames for 2 ticks, and then nothing.            |

## The tests of the package

The browser test of the game is the project `trial-game` of `@thrashplay/wishem-workbench-app` (`tests/trial-game.guide.spec.ts`). It plays a copy of the project in the workbench, and it checks that a new PNG file of `enemy-b` changes only the middle row.

`pnpm test --filter @thrashplay/wishem-trial-game` runs these tests. They need no build and no browser.

- `src/play-tests.test.ts` runs each kept play-test in a product construct in the test process.
- `src/asset-slots.test.ts` checks the manifest against the slots, the PNG files, the assets of the model (the type `Image`, the type `Name`, and the slot names), the animations, and the floor.
- `src/art-swap.test.ts` checks that each PNG file agrees with the hash of its asset, and that a new PNG file of one slot is a new version of that asset only.
- `src/views.test.ts` draws each view with the model of the project, and checks that a new image of one slot changes only the pieces of that slot (for the floor, only the cells of that slot).
- `src/input-map.test.ts` checks the input map against the script `Player`.
- `src/fresh-copy.test.ts` checks `freshCopy` and the script `fresh-copy`, with and without `--art`.
