# Spec Delta

## MODIFIED Requirements

### Requirement: The run controls are in the style guide

The components section of the style guide SHALL show the button, the run bar, and the stage frame in each state, in light mode and in dark mode.

#### Scenario: The specimens of the run controls

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Button", "Button, maker", "Button, disabled", "Run bar, stopped", "Run bar, starting", "Run bar, running", "Run bar, paused", "Run bar, paused at the start", "Run bar, failed", "Run bar, not done", "Run bar, no link", "Stage, stopped", "Stage, connecting", "Stage, no views", "Stage, no component type", "Stage, not reachable", "Stage, a picture", "Stage, refused input", "Stage, a picture scaled to fit", "Stage, a picture larger than the stage", "Stage, taking keys", "Stage, an input map that is not correct", "Stage, the game has the keys", "Stage, no part of the game takes the keys", "Stage, the outline of a selected entity", and "Stage, the outline in a scaled picture"

#### Scenario: The stage states with a next step

- **WHEN** a person opens the specimens "Stage, no views" and "Stage, no component type"
- **THEN** "Stage, no views" shows the text of no React views and the button `Go to New view of Player`, "Stage, no component type" shows the text of no component type and the button `Go to New component type`, and axe finds no violation in either

## ADDED Requirements

### Requirement: The zero state can have an action

The zero state SHALL show an action that it gets, such as a button, below its text and in the center. With no action, it SHALL look as before.

#### Scenario: A zero state with a button

- **WHEN** the zero state gets the label `Stage`, a text, and a maker button
- **THEN** the button is below the text, in the center, and in the focus order, and the style guide specimen "Zero state, an action" shows it in light mode and in dark mode

### Requirement: The stage frame shows the action of its zero state

With no picture, the stage frame SHALL pass the action that it gets to its zero state, below the text. With a picture, it SHALL show no action.

#### Scenario: A text and an action

- **WHEN** the stage frame gets a text, a maker button `Go to New component type` as its action, and no picture
- **THEN** it shows the zero state with the label `Stage`, the text, and the button below the text, and the button is in the focus order
