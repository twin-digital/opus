## ADDED Requirements

### Requirement: The entity row in the rename state

In the rename state, the entity row SHALL show a text box in the place of the name, in UI text with `surface`, `fg`, `control-border`, a focus ring in `accent`, and a caret in `maker`. The placeholder SHALL be in `fg-muted`. The short ID SHALL stay below the box. While the input waits, the row SHALL show the mono label `Saving` in `fg-muted`. A refusal SHALL show as a line in `danger-text` with the role `alert` below the row.

#### Scenario: The empty box

- **WHEN** the entity list shows the row of `Coin 2` in the rename state with no text
- **THEN** the row shows a text box with the placeholder `Coin 2` and the accessible name `Name of Coin 2`, and the short ID below it

#### Scenario: A narrow column

- **WHEN** the entity list is 390 pixels wide, and a row in the rename state has a refusal with a long reason
- **THEN** the text box fills the row, and the alert wraps with no horizontal scroll

### Requirement: The style guide shows the rename state of an entity row

The group `structure` of the style guide SHALL have the entity row in the rename state with an empty box, with a name, while it waits, with a refusal, and at 390 pixels, each with a screenshot in each theme and an axe check.

#### Scenario: The rename specimens

- **WHEN** the style guide test opens the group `structure` in the light theme and in the dark theme
- **THEN** it finds the specimens `Entity list, rename empty`, `Entity list, rename with name`, `Entity list, rename saving`, `Entity list, rename refused`, and `Entity list, rename narrow`, the screenshot of each matches its baseline, and axe finds no violation
