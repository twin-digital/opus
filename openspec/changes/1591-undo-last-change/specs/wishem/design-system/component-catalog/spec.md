# Spec Delta

## ADDED Requirements

### Requirement: The undo bar

The undo bar SHALL be a section with the label `Changes`, a bottom border, the neutral button `Undo last change`, and a line in `fg-muted`. With items, the line SHALL be `Last change: <items joined with ", ">.` and the button SHALL be enabled. With no items, the line SHALL be `No change to undo.` and the button SHALL be disabled. It SHALL take all its content as props.

#### Scenario: The states of the specimen

- **WHEN** a person opens the components section of the style guide in light and in dark
- **THEN** the specimens "Undo bar" show a step, no step, `A wish runs.`, busy, and a refusal line, and axe finds no violation

### Requirement: The other states of the undo bar

With a reason to disable, the line SHALL be the reason and the button SHALL be disabled. While busy, the button SHALL show its loading state. A refusal line SHALL show below in `danger-text`. The lines SHALL be in a polite live region. Below 640 px the line SHALL go below the button.

#### Scenario: A long list of items

- **WHEN** the undo bar gets five items in a narrow page
- **THEN** the line wraps below the button and nothing scrolls sideways
