# Spec Delta

## ADDED Requirements

### Requirement: The toggle button

The toggle button SHALL be a `button` with `aria-pressed`. A click, Enter, or Space SHALL report the other state. It SHALL have the look of the neutral button; not pressed, its text SHALL be `fg-muted`; pressed, it SHALL have the surface `ground`, the border `accent`, the text `fg`, and a check mark before the label that is hidden from a screen reader. A count SHALL show after the label in `font-mono` and SHALL be a part of the name. It SHALL add no token.

#### Scenario: The states of the toggle button

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimen "Toggle button" with a button not pressed, pressed, with a count, with the focus ring, and disabled, and the axe check finds no violation

### Requirement: The sort header of the table

When the caller gives a sort, the header cell of each sortable column SHALL hold a button with the header text, and a click, Enter, or Space SHALL report the column. The header cell of the sorted column SHALL have `aria-sort` and show the arrow of the direction; no other header cell SHALL have `aria-sort`. The table SHALL keep the order of the rows of the caller, and SHALL add no token.

#### Scenario: The states of a sortable table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimen "Table, sortable" with a column sorted ascending, a column sorted descending, and a header with the focus ring, and the axe check finds no violation

### Requirement: The filter bar of the problems panel

The filter bar SHALL be a group with the name `Filters` that holds the severity toggle buttons with their counts, the text box `Filter problems`, and the toggle button `Selected entity only`, in one row that wraps on a narrow width. The shown line SHALL be `text-small` in `fg-muted`. The bar SHALL use the components of the catalog and SHALL add no token.

#### Scenario: The states of the filter bar

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Problems, filters at the start", "Problems, a filter on", "Problems, no matching row", "Problems, no selected entity", and "Problems, sorted by file", and the axe check finds no violation
