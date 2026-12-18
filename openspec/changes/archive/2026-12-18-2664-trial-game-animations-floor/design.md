# Design

## Context

See proposal.md, "Why". The fixture game is the Wishem project `nodejs/wishem/trial-game/project/`. Its README (`trial-game/README.md`) gives the rules, the component types, the entities, and the slots.

- Rules: `project/product/scripts/rules.ts`. The stage is 608 x 688 (`STAGE`, also in `views/react/picture.tsx`). `EXPLOSION_TICKS` is 6.
- `Formation.ts` counts `step` in each wave. `Enemy.ts` writes `frame: step % 2`; `Enemy.tsx` draws `image2` at frame 1. Only the top row has a second picture.
- `Explosion.ts` sets `timer` to `EXPLOSION_TICKS` at a hit and counts it down. `Explosion.tsx` draws `image` while `timer > 0`.
- `Game.tsx` draws the slot `background` at 0, 0 and then each entity of `sprites`. The stage `div` has `overflow: hidden`.
- The model is `project/product/model/`: `definitions/ct_*.json`, `state.json`, `asset-files.json`. The order of the entities in `state.json` is the order of the scripts in a tick; `Game` is last.
- The manifest `project/asset-slots.json` has one key, `slots`. `src/index.ts` exports `AssetSlot`, `AssetSlots`, `readAssetSlots`, and `slotFile`.
- `art-judge/fixtures/asset-slots.json` is a byte copy of the manifest (`art-judge/src/cli.test.ts:203`), and the same test expects 13 slots. `art-judge/fixtures/brief.json` has words for each slot and `"background": "background"`. `readBrief` refuses a brief whose `background` is not a slot, a slot with no words, and words for a slot that is not in the manifest (`art-judge/src/inputs.ts:160`).
- `image-trial/run-config.example.json` has the groups `enemy-a` and `shield-block`. `image-trial/src/examples.test.ts` checks that each group slot is in the manifest.
- The change 2507 was not archived. This plan archives it with `--skip-specs`, because this change replaces its delta. This change adds the spec `wishem/asset-trial/trial-game` with the full contract.

## Goals / Non-Goals

Goals: the slots, the animations, and the floor of image trial 2, with placeholders, so that the game runs and the play-tests pass before a designer makes art; a manifest that names the frames and the layout for the checks, the judge, and the baseline of trial 2.

Non-goals:

- The checks of trial 2 (#2665), the judge of animations and screenshots (#2666), and the baseline endpoints (#2667). See "Consumers that other issues change".
- New art. The vision and the brief of trial 2 stay in the private files of the owner. No text of them goes into this change.
- A change of `fresh-copy`, `trial-pin`, or the rules of play.

## Decisions

### D1: The slot names and the order of the manifest

The names of the trial 1 slots stay, so that the pair check (`enemy-a`, `enemy-a-2`) and the series check (`shield-block` to `-3`) of `final-check.ts` keep their slots. A later frame is `<first>-<n>`. The 35 slots, in the order of the manifest:

`player-ship`, `enemy-a`, `enemy-a-2`, `enemy-a-3`, `enemy-a-4`, `enemy-b`, `enemy-b-2`, `enemy-b-3`, `enemy-b-4`, `enemy-c`, `enemy-c-2`, `enemy-c-3`, `enemy-c-4`, `player-shot`, `enemy-shot`, `explosion`, `explosion-2`, `explosion-3`, `explosion-4`, `shield-block`, `shield-block-2`, `shield-block-3`, `lives-icon`, `floor-base`, `floor-base-2`, `floor-patch`, `floor-patch-2`, `floor-edge-n`, `floor-edge-e`, `floor-edge-s`, `floor-edge-w`, `floor-corner-nw`, `floor-corner-ne`, `floor-corner-se`, `floor-corner-sw`.

`background` is removed: the floor covers the stage, so a background picture is never visible. Each description names only the use in the game, for example `The third frame of the enemy of the middle row.` and `A floor tile of the top edge of the patch: base floor to the north, patch floor to the south.` No description holds a word of the vision.

### D2: The enemy frames

`Enemy.ts` writes `frame: step % 4`. The Enemy type gets the asset fields `image3` and `image4`. Each enemy entity gets the four assets of its row in `image` to `image4`. `Enemy.tsx` draws `[image, image2, image3, image4][frame]`, and `image` when that field is empty.

### D3: The explosion frames

`EXPLOSION_TICKS` becomes 8, and `rules.ts` gets `EXPLOSION_FRAME_TICKS = 2`. The Explosion type gets the number field `frame` and the asset fields `image2` to `image4`. `Explosion.ts` writes `frame: 0` with `timer: 8` at a hit, and with each count down to `timer` it writes `frame: Math.min(3, Math.floor((8 - timer) / 2))`. `Explosion.tsx` draws the asset of `frame` while `timer > 0`. A field lets a kept play-test check the frames; a frame from `timer` in the view only would be visible to the view test only.

### D4: The floor is a component type of its own

A new component type `Floor` has 12 asset fields, one for each floor slot (labels `base`, `base 2`, `patch`, `patch 2`, `edge n`, `edge e`, `edge s`, `edge w`, `corner nw`, `corner ne`, `corner se`, `corner sw`). It has no script, because no value of it changes. One new entity holds it. It is the entity after `Explosion` and before `Game` in `state.json`, and the first entry of `sprites` of the game, so the view of the game draws it first. `Floor.tsx` (with `Floor.view.json`) draws one `Picture` for each cell of the layout. `Game` loses the field `background`, its prop, and its `Picture`.

### D5: The layout

`views/react/floor-layout.tsx` exports `FLOOR`: `tile` 32, `columns` 19, `rows` 22, `patch` `{ column: 12, row: 9, size: 4 }`, the map `tiles` from a character to the prop of the view and the slot, and `layout`. `Floor.tsx` draws cell (c, r) at x `32 c` and y `32 r`. Row 21 starts at y 672, and the stage `div` cuts its lower 16 pixels.

The characters: `.` `floor-base`, `:` `floor-base-2`, `p` `floor-patch`, `q` `floor-patch-2`, `n` `e` `s` `w` the edges, `A` `floor-corner-nw`, `B` `-ne`, `C` `-se`, `D` `-sw`. Outside the patch, a cell is `:` when `(3 c² + 5 r² + c r) mod 11 = 4`, else `.` (40 cells). In the patch, the inner cell is `p` when `c + r` is odd, else `q`. The layout:

```text
....:..:.......:..:
.........:.........
...................
...:...:......:...:
...................
:.:........:.:.....
:........:.:.......
...................
....:...:......:...
............AnnB...
..:.........wpqe...
....:..:....wqpe..:
.........:..DssC...
...................
...:...:......:...:
...................
:.:........:.:.....
:........:.:.......
...................
....:...:......:...
...................
..:..........:.....
```

### D6: The manifest

`asset-slots.json` gets `animations` and `floor` after `slots` (see "Interfaces"). `floor.layout` and `floor.tiles` are a copy of `FLOOR` with slot names in place of prop names; a test checks that they agree. The art judge reads only `slots`, and it ignores other keys (`readManifest`).

### D7: The placeholders

The PNG files are filled rectangles of one opaque colour, made as before. New own colours: `enemy-b`, `enemy-c`, and `explosion` keep theirs; `floor-base` and `floor-patch` get two new colours that differ from each other and from each other slot. Copies: frames 2 to 4 of each animation copy frame 1; `floor-base-2` copies `floor-base`; each other floor tile copies `floor-patch`. So a fresh copy shows the patch as one 4 x 4 square. The `COPIES` map of `asset-slots.test.ts` holds these.

### D8: The example groups

`run-config.example.json` gets the groups `enemy-a`, `enemy-b`, `enemy-c`, `explosion` (the frames of each animation), `shield-block` (3 slots), and `floor` (12 slots). `examples.test.ts` builds the expected groups from `animations` and `floor` of the manifest. The README of `image-trial` names the groups.

## Interfaces

Owner: `@thrashplay/wishem-trial-game`, `src/index.ts`. Callers: `readAssetSlots` in `image-trial` (`run.ts`, `submit.ts`, `gateway.ts`, `baseline.ts`, `calibrate.ts`, `measures.ts`, `evaluate.ts`); the checks of #2665, the judge of #2666, and the baseline of #2667 read `animations` and `floor`.

```ts
/** The manifest of the art slots. */
export interface AssetSlots {
  slots: AssetSlot[]
  /** The animations, each with its frame slots in order. */
  animations: SlotAnimation[]
  /** The tiled floor of the stage. */
  floor: SlotFloor
}

/** One animation of the game. */
export interface SlotAnimation {
  /** The name of the animation: the slot of its first frame. */
  name: string
  /** The frame slots, in the order of play. */
  frames: string[]
  /** True when the animation starts again after its last frame. */
  loop: boolean
  /** The ticks of one frame, or `null` for one frame at each step of the formation. */
  frameTicks: number | null
}

/** The tiled floor. */
export interface SlotFloor {
  /** The side of one square tile, in pixels. */
  tile: number
  columns: number
  rows: number
  /** The left top cell of the patch and its side in cells. */
  patch: { column: number; row: number; size: number }
  /** The slot of each character of `layout`. */
  tiles: Record<string, string>
  /** One text of `columns` characters for each row, from the top. */
  layout: string[]
}

/** The slot of the floor cell (column, row), counted from 0. */
export const floorSlotAt = (floor: SlotFloor, column: number, row: number): string
```

The views of the project (not package exports):

```ts
// views/react/floor-layout.tsx
export const FLOOR: {
  tile: number
  columns: number
  rows: number
  patch: { column: number; row: number; size: number }
  /** `prop`: base, base2, patch, patch2, edgeN, edgeE, edgeS, edgeW, cornerNw, cornerNe, cornerSe, or cornerSw. */
  tiles: Record<string, { prop: string; slot: string }>
  layout: readonly string[]
}
```

## Data Model

New: the component type `Floor` and its entity. Modified: `Enemy` (`image3`, `image4`), `Explosion` (`frame`, `image2` to `image4`), `Game` (no `background`), and the manifest.

```mermaid
classDiagram
  class AssetSlots {
    animations
    floor
  }
  class SlotAnimation
  class SlotFloor
  class Enemy {
    image3
    image4
  }
  class Explosion {
    frame
    image2_3_4
  }
  class Floor {
    base_base2_patch_patch2
    edge_NESW
    corner_NwNeSeSw
  }
  class Game
  AssetSlots "1" --> "4" SlotAnimation
  AssetSlots "1" --> "1" SlotFloor
  Game --> Floor : first of sprites
```

## Examples

Part of `asset-slots.json`:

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

`wishem test /t/copy` after the change: `13 play-tests: 13 passed`.

`fresh-copy /t/run-1 --art /t/art` with `background.png` in `/t/art`: `fresh-copy: background.png is not an art slot`, exit code 1.

## Failure Modes

No network call, no scheduled job, and no multi-step write. The change is files of a fixture and its tests.

## Package Impact

| Package                          | Published | Bump  | Why                                              |
| -------------------------------- | --------- | ----- | ------------------------------------------------ |
| `@thrashplay/wishem-trial-game`  | private   | major | New frames and floor; no `background`; two keys. |
| `@thrashplay/wishem-art-judge`   | private   | patch | Its test fixtures copy the new manifest.         |
| `@thrashplay/wishem-image-trial` | private   | patch | The example groups of the new fixture.           |

The major bump of a private package changes no published consumer.

## The architecture document

No task adds a command, a store, a read or a write of a store, a package, or a dependency. The row `trial-game` of the package table of `docs/architecture/README.md` ("a fixed shooter with placeholder art, the manifest of its art slots") stays true. No task changes `docs/architecture/README.md` or `render.mjs`.

## Rules of the tests

- Run the type check, lint, and the tests of each package through `heavy.mjs`, one package for each command.
- A play-test is first run against the old scripts to see it fail, then the scripts change.
- The new case of step 2.1 in `fresh-copy.test.ts` (background.png is not an art slot) runs the CLI with `execFile`. Give its call a `timeout` option of at least 3 times the measured time and less than the test timeout. The child process ends at the timeout, so the test leaves no process. Run `fresh-copy.test.ts` 5 times before the review: 3 plain runs and 2 runs with `under-load.mjs`. The other tests read the project of the package and start no process.
- A view test of a new image of one slot uses an image that differs from each other slot image (the restored-values rule).

## The test guide

The results are the results after the change. Steps 1 to 4 are automated tests (named in each step).

1. `pnpm --filter @thrashplay/wishem-trial-game test`. Result: each test passes, with 13 kept play-tests (`play-tests.test.ts`).
2. `fresh-copy /t/c`, then `wishem test --product /t/c/product/model --product-scripts /t/c/product/scripts --tests /t/c/product/tests`. Result: `wishem: 13 passed, 0 failed` (`play-tests.test.ts` runs the play-tests of the package project, and `fresh-copy.test.ts` checks that a fresh copy equals that project).
3. Draw the view of the floor, then give `floor-corner-ne` a new image. Result: only the cell at x 480, y 288 changes (`views.test.ts`).
4. `fresh-copy /t/d --art /t/art` with a 64 x 64 `background.png`. Result: `fresh-copy: background.png is not an art slot` and exit code 1 (`fresh-copy.test.ts`).
5. `fresh-copy /t/e`, then `wishem workbench /t/e`, press `Run`, and look at the stage. Result: a base-colour floor with one 4 x 4 square of the patch colour at x 384 to 511 and y 288 to 415; the enemies move and the formation turns at the edges; a shot that removes an enemy shows the explosion for about 400 ms.

## Consumers that other issues change

This change does not change these lines. They have no effect until the trial 2 run. See `design-record.md`.

- `image-trial/src/final-check.ts:49,92`: #2665.
- `image-trial/src/sheet.ts:11`: #2666.
- `image-trial/src/baseline.ts:345`: #2667.
- `art-judge` `measure`: the fixture brief names `floor-base` as `background`.

## Owner decisions (recommendations)

These are open. The plan uses the recommendation of each. The lead records the answer of the owner. The options are in `design-record.md`.

1. **The patch holds its border.** Recommendation: the 4 x 4 cells are the patch with its edges and corners, and 2 x 2 inner patch cells.
2. **The stage size.** Recommendation: the stage stays 608 x 688, and the last tile row shows half.
3. **The explosion time.** Recommendation: 8 ticks (400 ms), 2 ticks for each frame, one time.
4. **The enemy beat.** Recommendation: one frame for each step of the formation.
5. **The slot `background`.** Recommendation: remove it.
6. **The place of the patch and the base pattern.** Recommendation: columns 12 to 15 and rows 9 to 12, in the path of the formation, and the base pattern of D5.
7. **The group of the floor.** Recommendation: one group `floor` of 12 tiles with `groupUsd` 3.

## Risks / Trade-offs

- 418 `img` elements of the floor in each render: the floor props never change.
- Draft PR 2641 (#2085) has a browser test that expects a change of the middle row from `enemy-b`: the change that merges second fixes it.
- Change 2668 (PR 2675) edits `image-trial/README.md`: the second to merge resolves the text.
- A trial 1 rerun on the new fixture: a trial 1 run uses the commit of its pin.

## Migration Plan

None. A copy made before this change keeps its own slots. Trial 2 runs use a new pin after #2664 to #2670.
