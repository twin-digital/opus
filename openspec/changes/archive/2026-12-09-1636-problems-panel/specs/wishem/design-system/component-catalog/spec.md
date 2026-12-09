# Spec Delta

## MODIFIED Requirements

### Requirement: The tabs

The tabs component SHALL show a tab list with a name that the caller gives, one tab for each item, and the panel of the selected tab. A tab SHALL be `text-ui` in `fg-muted`; the selected tab SHALL be in `fg` with a bottom line of 2 pixels in `accent-text`; a tab under the pointer SHALL be in `fg`; a disabled tab SHALL be dimmed and SHALL NOT take focus. The focus ring SHALL be the ring of a button. Only the selected tab SHALL be in the focus order.

#### Scenario: The states of the tabs

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Tabs", "Tabs, second selected", "Tabs, hover", "Tabs, focus", "Tabs, disabled tab", "Tabs, narrow", and "Tabs, content after a label"

#### Scenario: The roles of the tabs

- **WHEN** a screen reader reads the specimen "Tabs"
- **THEN** it finds a `tablist` with its name, each `tab` with `aria-selected`, the selected `tab` with `aria-controls` that names the `tabpanel` that shows, and a `tabpanel` named by its tab

### Requirement: The toolkit package

The general components of the catalog SHALL be in the package `@thrashplay/wishem-ui`, with the token values and the CSS of the workbench. Its one module entry SHALL export only these components, `TaskStatus`, and the types of their props. The page and the style guide SHALL import them from the package. A component that is a part of the page SHALL stay in the page package.

#### Scenario: The entry of the package

- **WHEN** a test reads the value exports of `@thrashplay/wishem-ui`
- **THEN** they are `Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `Table`, `TaskStatus`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`, and no other

#### Scenario: The style guide after the move

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** each screenshot that `main` has, other than the groups `tabs` and `wish-box`, matches its baseline with no update, and the axe check of each group finds no violation

#### Scenario: The task status from the package

- **WHEN** a view of a project imports `TaskStatus` from `@thrashplay/wishem-ui`
- **THEN** the code check passes, and the page draws the component with the classes of the package

## ADDED Requirements

### Requirement: The tabs with content after a label

An item of the tabs SHALL be able to show content after its label, inside the tab. The text of that content SHALL be a part of the accessible name of the tab.

#### Scenario: Counts after a label

- **WHEN** a screen reader reads the specimen "Tabs, content after a label", whose second tab has the label `Problems` and the badges `2 errors` and `1 warning`
- **THEN** the name of the second tab holds `Problems`, `2 errors`, and `1 warning`

### Requirement: The tabs with kept panels

With one panel for each item, the tabs component SHALL keep each panel mounted, SHALL hide each panel of a tab that is not selected, and each tab SHALL name its own panel with `aria-controls`.

#### Scenario: Kept panels

- **WHEN** a person types in a text field of the first panel of tabs with a panel for each item, selects the second tab, and selects the first tab again
- **THEN** the text field holds the text, each `tab` has `aria-controls` that names its own `tabpanel`, and only the `tabpanel` of the selected tab is not hidden

### Requirement: The table

The table component SHALL show a `table` with a name that the caller gives, one header cell for each column, and one row for each item, in the order that the caller gives. A header cell SHALL be `text-label` in `font-mono`, upper case, in `fg-muted`. A cell SHALL be `text-ui` in `fg`, with a bottom line in `line`. A long text SHALL wrap in its cell. The table SHALL use the tokens of the catalog and no raw colour.

#### Scenario: No item

- **WHEN** the caller gives no item and the empty text `No problems.`
- **THEN** the component shows `No problems.` and no `table`

#### Scenario: The states of the table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Table", "Table, empty", "Table, long text", and "Table, narrow"

### Requirement: The table with a keyboard and a screen reader

The table SHALL be in a region with the name of the table that scrolls across when the table is wider than its container. The region SHALL take the focus, so that a person can scroll it with the keys. A screen reader SHALL find a `table` with its name, the column headers, and the rows.

#### Scenario: A narrow table

- **WHEN** the specimen "Table, narrow" is 320 pixels wide, and a person moves the focus to its region and presses Right
- **THEN** the region scrolls to the right, and the axe check finds no violation

### Requirement: The problems panel

The problems panel SHALL show the problems of the product as rows of the table (see `wishem/workbench/problems-panel`). The severity SHALL be a badge: `Error` in the danger role, `Warning` in the warning role, and `Message` in the info role. The file and the line SHALL be in `font-mono`. The panel and the count badges of its tab SHALL use the tokens and the components of the catalog, and SHALL add no token.

#### Scenario: The states of the problems panel

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Problems, none", "Problems, each severity", "Problems, long message", "Problems, no line and no thing", "Problems, more than the limit", "Dock, problems tab", and "Dock, narrow"

### Requirement: The style guide shows the table and the problems panel

The style guide SHALL have the groups `tables` and `problems`. Each group SHALL have a screenshot test in light mode and in dark mode, and an axe check with no violation.

#### Scenario: The states of the table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Table", "Table, empty", "Table, long text", and "Table, narrow"

#### Scenario: The screenshots of the new groups

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-tables-light.png`, `components-tables-dark.png`, `components-problems-light.png`, and `components-problems-dark.png` match the baselines, and the axe check of each group finds no violation
