# Spec Delta

## Purpose

Defines the fixture game of the trials of Wishem: its art slots with their sizes, its stage, and its kept play-tests.

## ADDED Requirements

### Requirement: The slots of the fixture game

The manifest `asset-slots.json` of the fixture game SHALL list the 13 slots with these sizes in pixels: `player-ship`, `enemy-a`, `enemy-a-2`, `enemy-b`, `enemy-c`, and `explosion` 64 x 64; `player-shot` 6 x 20; `enemy-shot` 10 x 20; `shield-block`, `shield-block-2`, and `shield-block-3` 20 x 20; `lives-icon` 32 x 32; `background` 608 x 688. The PNG file, the asset, and the drawn size of each slot SHALL have the size of the manifest. The description of a slot SHALL name only its use in the game.

#### Scenario: The manifest and the files

- **WHEN** the test of the slots reads the manifest, each PNG file, and each asset of the model
- **THEN** each file and each asset has the size of its slot

### Requirement: The formation fits the stage

The stage SHALL be 608 x 688 pixels. The formation of 3 rows of 7 enemies SHALL fit in the stage with a gap between enemies, SHALL step sideways and down as before, and SHALL turn at each edge with no enemy outside the stage. The player SHALL stay inside the stage at each edge.

#### Scenario: An edge

- **WHEN** the formation steps to the right edge of the stage
- **THEN** no enemy is outside the stage, and the next step moves the formation down and turns it

### Requirement: The kept play-tests pass at the new sizes

Each kept play-test of the fixture game SHALL pass with the placeholder pictures. The rules of the play-tests SHALL stay as before; only the numbers of positions and ticks change.

#### Scenario: A run of the play-tests

- **WHEN** `pnpm --filter @thrashplay/wishem-trial-game test` runs
- **THEN** each of the 12 kept play-tests passes
