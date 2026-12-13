## ADDED Requirements

### Requirement: The app bar has the export control

With an export handler, the menu `Project` of the app bar SHALL have the item `Export to Windows` after `Build`. The item SHALL be disabled while an export runs. While an export runs, the bar SHALL show a spinner and `Exporting` with the step text, with the role `status`. The marks of a build and of an export SHALL show at the same time when both run.

#### Scenario: The menu

- **WHEN** a person opens the menu `Project` of a workbench with a project
- **THEN** the menu has `Build` and `Export to Windows`

#### Scenario: An export runs

- **WHEN** an export is in the step `electron`
- **THEN** the bar shows `Exporting` and `Getting Electron` with the role `status`, and `Export to Windows` is disabled

### Requirement: The step text of an export

The step `build` SHALL show `Building the game`, the step `electron` SHALL show `Getting Electron`, and the step `zip` SHALL show `Writing the zip`.

#### Scenario: The step zip

- **WHEN** an export is in the step `zip`
- **THEN** the bar shows `Writing the zip`

### Requirement: The result of an export

A done export SHALL show the line `Exported: <file>` with the role `status`, and a link `Download` to `/@wishem/export/download` with the attribute `download`. A failed export SHALL show an alert with `The export failed.` and the lines in a preformatted block. A new export SHALL hide the result of the last export. The result of a build and the result of an export SHALL show as two lines.

#### Scenario: A done export

- **WHEN** the export is done with `build/my-game-windows.zip`
- **THEN** the bar shows `Exported: build/my-game-windows.zip` and a link `Download`

#### Scenario: A failed export

- **WHEN** the export failed with two lines
- **THEN** the bar shows an alert with `The export failed.` and the two lines

### Requirement: The style guide shows the export control

The style guide group `app-bar` SHALL show "App bar, menu with export", "App bar, exporting", "App bar, exported", "App bar, export failed", and "App bar, building and exporting", with screenshot tests and axe tests in the light and the dark theme.

#### Scenario: The specimens

- **WHEN** the screenshot tests of the group `app-bar` run in the light and the dark theme
- **THEN** each of the five specimens matches its baseline, and axe finds no violation
