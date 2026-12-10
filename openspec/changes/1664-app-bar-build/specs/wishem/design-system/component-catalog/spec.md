## ADDED Requirements

### Requirement: The menu button

The catalog SHALL have a menu button: a button with a label that opens a menu of actions below it. The menu SHALL have the look of the menu of the catalog. Each item SHALL be data: an ID, a label, an optional disabled mark, an optional shortcut text, and an optional link. The menu button SHALL report the ID of a chosen item that is not a link. A disabled item SHALL be dimmed, and a person SHALL NOT be able to choose it. The menu SHALL be drawn in the theme scope of the button.

#### Scenario: A person chooses an item with the pointer

- **WHEN** a person clicks the button `Project` and then the item `Build`
- **THEN** the menu closes, and the caller gets `build`

#### Scenario: A link item

- **WHEN** an item has a link, and a person chooses it
- **THEN** the web browser opens the link, and the caller gets no ID

### Requirement: The menu button with a keyboard

A person SHALL reach the button with Tab. Enter, Space, or Down Arrow SHALL open the menu and highlight the first item that is not disabled. Up Arrow, Down Arrow, Home, and End SHALL move the highlight, and SHALL skip a disabled item. Enter SHALL choose the highlighted item. Escape SHALL close the menu with no choice. After a close, the button SHALL have the focus. The menu SHALL have the role `menu` with the name of the label, and each item the role `menuitem`.

#### Scenario: Keyboard only

- **WHEN** a person presses Tab until `Project` has the focus, presses Enter, presses Down Arrow, and presses Escape
- **THEN** the menu opens with the first item highlighted, the highlight moves, the menu closes, and `Project` has the focus

### Requirement: The app bar shows the project name

When the app bar gets a project name, it SHALL show the name after the title, with a separator, in the mono typeface. A long name SHALL truncate before the title. With no project name, the app bar SHALL be as before.

#### Scenario: The project my-game

- **WHEN** the app bar gets the title `Wishem` and the project `my-game`
- **THEN** it shows `wishem.`, then `/`, then `my-game`

### Requirement: The app bar has the build control

When the app bar gets a build function, it SHALL have a menu button `Project` with the item `Build`. When it also gets a guide link, the menu SHALL have the link item `Guide`. While a build runs, the app bar SHALL show a spinner and `Building` as a status, and `Build` SHALL be disabled. At the end, a line under the bar SHALL show `Built: <folder>` as a status, or `The build failed.` and the lines of the failure as an alert. No line SHALL hold an absolute path.

#### Scenario: A build runs

- **WHEN** the app bar gets the build state `running`
- **THEN** it shows `Building`, and the item `Build` is disabled

#### Scenario: A build passed

- **WHEN** the app bar gets the build state `done` with the folder `build/my-game`
- **THEN** the line under the bar shows `Built: build/my-game`

#### Scenario: A build failed

- **WHEN** the app bar gets the build state `failed` with two lines
- **THEN** an alert under the bar shows `The build failed.` and the two lines

### Requirement: The style guide shows the menu button and the build control

The style guide SHALL have the group `menu-button` (the button closed, open, and to try) and the group `app-bar` (the app bar with the project name, with a long name, with the menu open, with a build that runs, with a build that passed, and with a build that failed), in light and dark. Each group SHALL have a screenshot test and an axe test in each theme.

#### Scenario: The groups pass

- **WHEN** the style guide tests run for `menu-button` and `app-bar`
- **THEN** the screenshots match in light and dark, and axe finds no violation
