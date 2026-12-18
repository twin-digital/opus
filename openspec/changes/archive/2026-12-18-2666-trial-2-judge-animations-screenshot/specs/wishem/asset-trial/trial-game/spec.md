## ADDED Requirements

### Requirement: The scene of the screenshot

The package SHALL export the scene of the screenshot of the judge: one fixed moment of play on the stage of 608 x 688 pixels, as a list of pieces in the order of drawing, each with its slot and its left top corner. The floor of the manifest layout SHALL come first. Each enemy, the player, and each shield block SHALL be at its place in the start state. The scene SHALL also hold one explosion, one shot of each kind, the lives icons, and the shield block series.

#### Scenario: The scene agrees with the start state

- **WHEN** the test reads the start state of the project
- **THEN** each enemy, the player, and each shield block of the scene is at the place of its entity in the start state

#### Scenario: The scene uses only slots of the manifest

- **WHEN** the test reads the scene and the manifest
- **THEN** each slot of the scene is a slot of the manifest, and the scene holds `floor-patch`, `explosion-2`, `shield-block-2`, `shield-block-3`, and `lives-icon`
