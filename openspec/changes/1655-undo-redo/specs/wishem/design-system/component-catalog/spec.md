# Spec Delta

## MODIFIED Requirements

### Requirement: The undo bar

The undo bar SHALL be a section with the label `Changes`, a bottom border, the neutral buttons `Undo` and `Redo`, and a line in `fg-muted`. A button with a label SHALL read `Undo: <label>` or `Redo: <label>` and be enabled; with no label it SHALL read `Undo` or `Redo` and be disabled. With no undo label, the line SHALL be the note, or `No change to undo.`. It SHALL take all its content as props.

#### Scenario: The states of the specimen

- **WHEN** a person opens the components section of the style guide in light and in dark
- **THEN** the specimens "Undo bar" show both steps, an undo step only, a redo step only, no step, a limit, `A wish runs.`, `Not connected.`, busy, a done line, and a refusal line, and axe finds no violation

### Requirement: The other states of the undo bar

With a reason to disable, the line SHALL be the reason and both buttons SHALL be disabled. While busy, the pressed button SHALL show its loading state and the other button SHALL be disabled. A done line SHALL show below in `fg-muted`, and a refusal line in `danger-text`. The lines SHALL be in a polite live region. `Undo` SHALL have `aria-keyshortcuts` `Control+Z`, and `Redo` SHALL have `Control+Shift+Z Control+Y`. Below 640 px the buttons and the line SHALL wrap.

#### Scenario: A long list of items

- **WHEN** the undo bar gets two labels of 40 characters in a narrow page
- **THEN** the buttons and the line wrap, and nothing scrolls sideways
