## ADDED Requirements

### Requirement: The stage frame shows the outline of the selected entity

When the stage frame gets an entity ID to outline, it SHALL draw one ring around the box of each marked picture of that entity: a 2-pixel line in `accent-text` with a 2-pixel gap in `ground` between the box and the line. The rings SHALL be in a layer above the picture that is hidden from a screen reader and takes no press of the pointer. The layer SHALL NOT change the size of the frame or of the picture. The stage frame SHALL add no token.

#### Scenario: Two rings

- **WHEN** the stage frame gets a picture with two marked pictures of the entity `e_player` and one of `e_coin`, and the outline `e_player`
- **THEN** it shows two rings, each around one picture of `e_player`, and the frame and the picture have the same size as with no outline

#### Scenario: A scaled picture

- **WHEN** the stage frame scales the picture down, and it gets an outline
- **THEN** each ring is around the scaled box of its picture

### Requirement: The stage controls

The stage controls SHALL be one row above the run bar: the button `Larger stage` when the page is wide, the toggle button `Selection outline`, and the hint `Alt+click selects an entity.` in `text-small` and `fg-muted`. The row SHALL wrap on a narrow width. The row SHALL use the components of the catalog and SHALL add no token.

#### Scenario: A narrow page

- **WHEN** the page is 800 pixels wide
- **THEN** the row shows `Selection outline` and the hint, and no `Larger stage`

## MODIFIED Requirements

### Requirement: The run controls are in the style guide

The components section of the style guide SHALL show the button, the run bar, and the stage frame in each state, in light mode and in dark mode.

#### Scenario: The specimens of the run controls

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Button", "Button, maker", "Button, disabled", "Run bar, stopped", "Run bar, starting", "Run bar, running", "Run bar, paused", "Run bar, paused at the start", "Run bar, failed", "Run bar, not done", "Run bar, no link", "Stage, stopped", "Stage, connecting", "Stage, no views", "Stage, not reachable", "Stage, a picture", "Stage, refused input", "Stage, a picture scaled to fit", "Stage, a picture larger than the stage", "Stage, taking keys", "Stage, an input map that is not correct", "Stage, the game has the keys", "Stage, no part of the game takes the keys", "Stage, the outline of a selected entity", and "Stage, the outline in a scaled picture"

### Requirement: The style guide shows the layout controls

The components section SHALL show, in light mode and in dark mode, the specimens "Panel, folded", "Dock, folded", "Dock, folded with problems", "Dock, set height", "Dock handle", "Run area handle", "Larger stage, pressed", "Stage controls", and "Stage controls, outline off".

#### Scenario: The specimens of the layout controls

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the layout controls in light mode and in dark mode, and the axe check of the section finds no violation
