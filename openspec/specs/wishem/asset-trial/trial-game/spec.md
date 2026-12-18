# wishem/asset-trial/trial-game Specification

## Purpose

Defines the fixture game of the image trials of Wishem: its art slots and their sizes, its animations, its tiled floor, its placeholder art, its manifest, and its kept play-tests.

## Requirements

### Requirement: The slots of the fixture game

The manifest `asset-slots.json` SHALL list 35 slots, with these sizes in pixels: `player-ship`, the 12 enemy frames (`enemy-a` to `enemy-c-4`), and the 4 `explosion` frames 64 x 64; `player-shot` 6 x 20; `enemy-shot` 10 x 20; `shield-block` to `shield-block-3` 20 x 20; `lives-icon` and the 12 floor tiles 32 x 32. The manifest SHALL have no slot `background`. The PNG file, the asset, and the drawn size of each slot SHALL have the size of the manifest.

#### Scenario: The manifest and the files

- **WHEN** the test of the slots reads the manifest, each PNG file, and each asset of the model
- **THEN** each of the 35 slots has one PNG file and one asset of its size, and no other PNG file is in the assets folder

#### Scenario: The words of a slot

- **WHEN** a reader reads the description of a slot
- **THEN** it names only the use of the slot in the game, in one line

### Requirement: The manifest names the frames of each animation

The manifest SHALL have the key `animations`: one entry for each of `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`, with its four frame slots in order, `loop`, and `frameTicks`. The enemies SHALL have `loop` `true` and `frameTicks` `null` (one frame for each step of the formation). The explosion SHALL have `loop` `false` and `frameTicks` 2. Each frame SHALL be a slot of the manifest and SHALL be in one animation only.

#### Scenario: A reader finds the frames of an enemy

- **WHEN** a consumer reads the animation `enemy-b` of the manifest
- **THEN** its frames are `enemy-b`, `enemy-b-2`, `enemy-b-3`, and `enemy-b-4`, in this order, and it loops

### Requirement: The enemies loop four frames

Each enemy SHALL show frame `step mod 4` of its row, where `step` is the count of steps of the formation in the wave. The frame SHALL change only at a step of the formation. All enemies SHALL show the same frame number. A new wave SHALL start at the first frame.

#### Scenario: Five steps of the formation

- **WHEN** the formation makes 5 steps
- **THEN** each enemy shows the frames 2, 3, 4, 1, and 2 of its row in turn, and no frame changes between two steps

### Requirement: The explosion plays four frames one time

The explosion SHALL show for 8 ticks where a player shot removed an enemy or an enemy shot hit the player. It SHALL show each of its four frames for 2 ticks, in order, and SHALL then show nothing. A new hit during the explosion SHALL start it again at the first frame at the new place.

#### Scenario: A shot removes an enemy

- **WHEN** a player shot removes an enemy
- **THEN** the explosion shows `explosion` for ticks 1 and 2, `explosion-2` for ticks 3 and 4, `explosion-3` for ticks 5 and 6, `explosion-4` for ticks 7 and 8, and nothing at tick 9

#### Scenario: A new hit during the explosion

- **WHEN** a player shot removes an enemy while the explosion shows `explosion-4` at a different place
- **THEN** in that tick the explosion shows `explosion` at the place of the removed enemy, and it then shows each of its four frames for 2 ticks again

### Requirement: A tiled floor covers the stage

The stage SHALL stay 608 x 688 pixels. The floor SHALL be a grid of 32 x 32 pixel tiles, 19 columns by 22 rows, from the left top corner of the stage. The last row SHALL show its top 16 pixels. The floor SHALL be under each other piece of the stage. Each cell SHALL show the tile slot of the fixed layout.

#### Scenario: The view of the game

- **WHEN** the view of the game draws the stage
- **THEN** it draws 418 floor tiles before the pieces, the tile of column 3 and row 2 at x 96 and y 64, and no tile outside the 19 columns and 22 rows

### Requirement: The fixed layout of the floor

The floor SHALL have one patch of 4 x 4 cells at columns 12 to 15 and rows 9 to 12 (0-based). The four corner cells of the patch SHALL show `floor-corner-nw`, `-ne`, `-se`, and `-sw`. Each other border cell SHALL show the edge tile of its side (`floor-edge-n`, `-e`, `-s`, `-w`). The four inner cells SHALL show `floor-patch` and `floor-patch-2` in a checker. Each cell outside the patch SHALL show `floor-base` or `floor-base-2`.

#### Scenario: The patch

- **WHEN** a test reads the layout
- **THEN** cell (12, 9) is `floor-corner-nw`, cell (13, 9) is `floor-edge-n`, cell (15, 11) is `floor-edge-e`, cell (13, 10) is `floor-patch`, cell (14, 10) is `floor-patch-2`, and each cell outside columns 12 to 15 or rows 9 to 12 is a base tile

#### Scenario: Each tile slot shows

- **WHEN** a test counts the cells of each floor slot
- **THEN** each of the 12 floor slots has at least one cell

### Requirement: The manifest gives the layout of the floor

The manifest SHALL have the key `floor` with the tile size, the columns, the rows, the place and size of the patch, the map from each layout character to its slot, and the layout as one text of 19 characters for each of the 22 rows. The layout of the manifest SHALL be the layout that the view draws.

#### Scenario: The manifest and the view agree

- **WHEN** the test of the floor reads the manifest and the layout of the view
- **THEN** the two layouts are the same, and each character of the layout maps to a floor slot of the manifest

### Requirement: Each new slot has a placeholder

The PNG file of each slot SHALL be a filled rectangle of one opaque colour. Each slot SHALL have a colour of its own, except: frames 2 to 4 of an animation SHALL have the colour of frame 1; `shield-block-2` and `shield-block-3` SHALL have the colour of `shield-block`; `floor-base-2` SHALL have the colour of `floor-base`; each other floor tile SHALL have the colour of `floor-patch`.

#### Scenario: A fresh copy runs before new art

- **WHEN** a designer starts the workbench in a fresh copy and presses `Run`
- **THEN** the game runs with the placeholders, and the patch shows as one 4 x 4 square of the patch colour on the base colour

### Requirement: New art of one slot changes only its pieces

A new PNG file of one slot SHALL change only the pieces that show that slot. A new floor tile SHALL change only the cells of that tile slot. A new frame SHALL change only the pieces that show that frame.

#### Scenario: A new corner tile

- **WHEN** a test gives `floor-corner-ne` a new image and draws the view of the floor
- **THEN** only cell (15, 9) changes

### Requirement: The formation fits the stage

The stage SHALL be 608 x 688 pixels. The formation of 3 rows of 7 enemies SHALL fit in the stage with a gap between enemies, SHALL step sideways and down, and SHALL turn at each edge with no enemy outside the stage. The player SHALL stay inside the stage at each edge.

#### Scenario: An edge

- **WHEN** the formation steps to the right edge of the stage
- **THEN** no enemy is outside the stage, and the next step moves the formation down and turns it

### Requirement: The kept play-tests pass

Each kept play-test of the fixture game SHALL pass with the placeholder pictures. A kept play-test SHALL check the four frames of the enemies, and another SHALL check the four frames of the explosion.

#### Scenario: A run of the play-tests

- **WHEN** `pnpm --filter @thrashplay/wishem-trial-game test` runs
- **THEN** each of the 13 kept play-tests passes

### Requirement: The fixture has an image type

The type `Image` of the product model of the fixture game SHALL have a `bytes` field that accepts `image/*` and the `number` fields `width` and `height`, with the IDs of the type `Image` of a project that `wishem new` writes. A new image asset in a fresh copy SHALL need no change of a component type.

#### Scenario: A new image asset needs no type change

- **WHEN** a consumer reads the product model of a fresh copy and asks the image pipeline for a new image asset
- **THEN** the image pipeline finds the type `Image` as the image type, and it does not refuse with `The product has no image type`

### Requirement: Each slot asset is a named image asset

Each slot asset SHALL have one `Image` component that holds the placeholder of its slot, and one component of the type `Name` whose field `Name` holds the name of its slot. No other asset SHALL have the name of a slot.

#### Scenario: A reader finds a slot asset by its name

- **WHEN** a consumer reads the names of the assets of the product model
- **THEN** each slot of the manifest has exactly one asset with its name, and that asset holds the file `assets/<slot>.png` of the slot

### Requirement: The workbench gives each slot asset its pipeline

The fixture SHALL hold no pipeline. The image pipeline SHALL give each slot asset a pipeline at the start of the workbench, with no change of a component type of the product.

#### Scenario: The start of the workbench

- **WHEN** the image pipeline adopts each slot asset of a fresh copy
- **THEN** each slot asset gets a pipeline with one `File` stage that holds its placeholder, and the component types of the product do not change

### Requirement: The scene of the screenshot

The package SHALL export the scene of the screenshot of the judge: one fixed moment of play on the stage of 608 x 688 pixels, as a list of pieces in the order of drawing, each with its slot and its left top corner. The floor of the manifest layout SHALL come first. Each enemy, the player, and each shield block SHALL be at its place in the start state. The scene SHALL also hold one explosion, one shot of each kind, the lives icons, and the shield block series.

#### Scenario: The scene agrees with the start state

- **WHEN** the test reads the start state of the project
- **THEN** each enemy, the player, and each shield block of the scene is at the place of its entity in the start state

#### Scenario: The scene uses only slots of the manifest

- **WHEN** the test reads the scene and the manifest
- **THEN** each slot of the scene is a slot of the manifest, and the scene holds `floor-patch`, `explosion-2`, `shield-block-2`, `shield-block-3`, and `lives-icon`
