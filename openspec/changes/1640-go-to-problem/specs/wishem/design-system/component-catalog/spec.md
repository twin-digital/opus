# Spec Delta

## ADDED Requirements

### Requirement: The table with selectable rows

When the caller gives a selection, the table SHALL be a grid with `aria-readonly`, each row SHALL have `aria-selected`, and the rows SHALL take the focus in place of the region: one row in the focus order, Up, Down, Home, and End to move the focus, and Enter, Space, or a click to activate a row. Left and Right SHALL scroll the region.

#### Scenario: The rows of the specimen

- **WHEN** a person opens the components section
- **THEN** the specimen "Table, selectable" is a grid whose rows have `aria-selected`, and Down moves the focus to the next row

### Requirement: The look of a selectable row

The selected row of a selectable table SHALL have the surface `ground` and a start border of 2 pixels in `accent`. A row with the focus SHALL show the focus outline in `accent`. The table SHALL add no token.

#### Scenario: The states of a selectable table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimen "Table, selectable" with a selected row and a row with the focus ring, and the axe check finds no violation

### Requirement: The marks of a problem

The mark of a code line SHALL be a `mark` element with the surface `surface` and a start border of 2 pixels in the text role of the severity (`danger-text`, `warning-text`, `info-text`). The mark of a component, a field, or an asset SHALL be an outline of 2 pixels in the same role. The mark of an entity and of the tab `Code` SHALL be a badge: `Error` (`danger`) or `Warning` (`warning`). The marks SHALL add no token.

#### Scenario: The states of the marks

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Problems, selected row with a place", "Problems, selected row with no place", "Problems, thing not on the page", "Code, marked line", "Code, line not in the file", "Code, files of a type", "Entity list, problem marks", and "Inspector, marked field"
