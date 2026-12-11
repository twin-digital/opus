# Spec Delta

## MODIFIED Requirements

### Requirement: The toolkit package

The general components of the catalog SHALL be in the package `@thrashplay/wishem-ui`, with the token values and the CSS of the workbench. Its one module entry SHALL export only these components, `TaskStatus`, and the types of their props. The page and the style guide SHALL import them from the package. A component that is a part of the page SHALL stay in the page package.

#### Scenario: The entry of the package

- **WHEN** a test reads the value exports of `@thrashplay/wishem-ui`
- **THEN** they are `Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Menu`, `Panel`, `Quote`, `Select`, `Spinner`, `Splitter`, `Table`, `TaskStatus`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`, and no other

#### Scenario: The style guide after the move

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** each screenshot that `main` has, other than the groups `tabs`, `wish-box`, `problems`, `packages`, `secrets`, `panels`, and `layout`, matches its baseline with no update, and the axe check of each group finds no violation

#### Scenario: The task status from the package

- **WHEN** a view of a project imports `TaskStatus` from `@thrashplay/wishem-ui`
- **THEN** the code check passes, and the page draws the component with the classes of the package

## ADDED Requirements

### Requirement: The panel folds

When the caller gives `onFold`, the header of the panel SHALL start with a quiet button with `aria-expanded` and the name `Fold <title>` (open) or `Open <title>` (folded). A folded panel SHALL show only its header. Its body and its footer SHALL stay mounted and hidden.

#### Scenario: A folded panel

- **WHEN** a panel gets the title `Packages`, `folded` true, and `onFold`
- **THEN** it shows the header with the button `Open Packages` (`aria-expanded` false) and the title, and no body and no footer; a click on the button calls `onFold` with false

### Requirement: The splitter

The splitter SHALL be a focusable `separator` (`tabindex` 0) with the name, `aria-orientation`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-valuetext` `<value> pixels` that the caller gives. It SHALL be a hit area of 8 pixels across, with a line of 1 pixel in `line` at its center. Under the pointer and during a drag, the line SHALL be `accent-text`, with the resize pointer of its orientation. Its focus ring SHALL be the ring of a button.

#### Scenario: The states of the splitter

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Splitter, vertical", "Splitter, horizontal", "Splitter, hover", and "Splitter, focus"

### Requirement: The splitter moves

A drag SHALL change the value by the distance of the pointer. The arrow keys of the axis of the splitter SHALL change the value by 16, and by 64 with Shift. Home SHALL give the least value, and End the largest value. A double click and Enter SHALL call the reset of the caller. Each value SHALL be in the range of the caller.

#### Scenario: The keys of the splitter

- **WHEN** a vertical splitter has the value 400, the range 320 to 900, and the focus, and the person presses ArrowRight, then Shift+ArrowLeft, then End
- **THEN** the caller gets 416, then 352, then 900

#### Scenario: A drag past the range

- **WHEN** a person drags a vertical splitter with the value 400 and the range 320 to 900 by 200 pixels to the left
- **THEN** the caller gets 320

### Requirement: The style guide shows the layout controls

The components section SHALL show, in light mode and in dark mode, the specimens "Panel, folded", "Dock, folded", "Dock, folded with problems", "Dock, set height", "Dock handle", "Run area handle", and "Larger stage, pressed".

#### Scenario: The specimens of the layout controls

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the layout controls in light mode and in dark mode, and the axe check of the section finds no violation
