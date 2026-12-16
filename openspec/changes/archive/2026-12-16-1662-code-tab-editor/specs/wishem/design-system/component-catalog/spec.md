# Spec Delta

## ADDED Requirements

### Requirement: The look of the code editor

The code editor SHALL use the mono typeface and only these tokens: the text `fg`, the surface `ground`, the marked line and the tooltip `surface`, the line numbers and comments `fg-muted`, the border and the selection `line`, the focus outline `accent`, keywords `accent-text`, strings `spirit-text`, numbers and literals `info-text`, and the problem marks `danger-text`, `warning-text`, and `info-text`. The editor SHALL add no token.

#### Scenario: The colors in dark mode

- **WHEN** a person opens the specimen "Code editor, a file" in dark mode
- **THEN** each color of the editor comes from a token of the dark theme

### Requirement: The marks of the code editor

A problem line SHALL have a start border of 2 pixels and a wavy underline of the range in `danger-text` (error) or `warning-text` (warning). The marked line of a go-to SHALL have the look of "The marks of a problem". The badge `Not saved` SHALL be a `warning` badge.

#### Scenario: A problem line

- **WHEN** a person opens the specimen "Code editor, problem line"
- **THEN** the line has the start border and the underline in `danger-text`

### Requirement: The style guide shows the code editor

The components section SHALL show the specimens "Code editor, no file", "Code editor, a file", "Code editor, not saved", "Code editor, problem line", "Code editor, saved with problems", "Code editor, changed outside", and "Code editor, leave check", in light mode and in dark mode, with screenshot tests and the axe check.

#### Scenario: The states of the editor

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the code editor in light mode and in dark mode, and the axe check finds no violation
