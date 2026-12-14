## ADDED Requirements

### Requirement: The style guide shows the components of the asset view

The style guide SHALL show `ImageTabPanel` with `ImageTabHead`, the image tab of the tab list, `ResultPanel` with `AssetSize`, `StageList` with `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `AddImageMenu`, and `NewImageDialog`, each in each state of the table "States" of the design of `2333-image-asset-view`, in light and dark. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of a stage row

- **WHEN** a person opens the specimens of `StageRow`
- **THEN** the rows idle, selected, working, out of date, failed, off, and the row `Result` show, each in light and in dark

#### Scenario: A narrow specimen

- **WHEN** a person opens the specimens of `ImageTabPanel`
- **THEN** one specimen has a width of 320 pixels, with the list of the stages above the panel

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the image tab

## MODIFIED Requirements

### Requirement: The import controls

The menu button `Add image` SHALL be the maker variant, as an action of the designer. Each result SHALL show the name of the file and its state: waiting and importing in `fg-muted`, imported in `success-text`, and a failure in `danger-text`. The list of results SHALL be in an element with the role `status`. The button `Clear results` SHALL be a quiet button. The overlay SHALL cover the viewport, SHALL NOT take pointer events, and SHALL show its text on `surface` with a dashed border in `maker`.

#### Scenario: The overlay in forced states

- **WHEN** a person opens the style guide
- **THEN** it shows the overlay in a frame with no drag, in light mode and in dark mode

#### Scenario: A change of one result

- **WHEN** the state of one of 20 results changes
- **THEN** the element with the role `status` has `aria-atomic` `false`, so a screen reader reads only the changed text

#### Scenario: A long file name

- **WHEN** a result has a name of 255 characters with no space
- **THEN** the name wraps in the column, and no part needs a horizontal scroll

#### Scenario: A narrow viewport

- **WHEN** the section is shown in a viewport 390 pixels wide
- **THEN** the button, the results, and the list have the full width, and no part needs a horizontal scroll

### Requirement: The long asset list with a keyboard and a screen reader

The button of the long asset list SHALL be a native button with `aria-expanded` (`false` for the last 8, `true` for all) and `aria-controls` that names the list. Its accessible name SHALL be its text and the word `assets`, for example `Show all 20 assets`. The list SHALL have the count text as its description. After an activation, the focus SHALL stay on the button. The list SHALL be one stop of the Tab order (see "The asset list with a keyboard").

#### Scenario: Activation with the keyboard

- **WHEN** the button `Show all 20 assets` has the focus and the designer presses Enter
- **THEN** the list shows 20 items, the button has the name `Show the last 8 assets` and `aria-expanded="true"`, and the focus stays on it

#### Scenario: The Tab order of the section

- **WHEN** the designer moves the focus with Tab through the assets section of the panel with 20 assets, no selected asset, and no import result
- **THEN** the focus goes to `Add image`, then to the button of the long list, then to the first shown option, and then out of the section
