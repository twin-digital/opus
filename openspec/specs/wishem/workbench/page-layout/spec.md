# wishem/workbench/page-layout Specification

## Purpose

TBD - created by archiving change 1658-panel-sizes. Update Purpose after archive.

## Requirements

### Requirement: The dock folds

The dock SHALL have a quiet button at the end of its tab line, with `aria-expanded` and the name `Fold dock` (open) or `Open dock` (folded). A folded dock SHALL be one line with the tab list `Dock`: each tab, and the counts of the tab `Problems`. The panels of the tabs SHALL stay mounted and hidden. A selection of a tab (a click, or the arrow keys in the tab list) SHALL open the dock and select that tab. The main area SHALL take the room that the dock gives.

#### Scenario: A person folds the dock

- **WHEN** the dock shows the tab `Wishes` with text in the prompt box, and the person presses `Fold dock`
- **THEN** the dock is one line with the tabs `Wishes` and `Problems` and the counts, the button is `Open dock`, and the main area is higher by the height that the dock gave

#### Scenario: A click on a tab opens the dock

- **WHEN** the dock is folded, and the person clicks the tab `Wishes`
- **THEN** the dock is open, the tab `Wishes` is selected, and the prompt box keeps its text

### Requirement: The height of the dock

While the dock is open, a splitter with the name `Dock height` SHALL be above the dock, across the full width. Its value SHALL be the height of the dock in pixels. ArrowUp and a drag up SHALL make the dock higher, and ArrowDown and a drag down lower. A set height SHALL replace the maximum height `--dock-max-height`. The reset SHALL remove the set height.

#### Scenario: A drag of the handle

- **WHEN** the window is 1440 by 900 pixels, the dock has no set height, and the person drags the handle `Dock height` up by 100 pixels
- **THEN** the dock is 100 pixels higher than before, and the handle has the new height as its value

#### Scenario: A double click

- **WHEN** the dock has a set height, and the person double clicks the handle `Dock height`
- **THEN** the dock has no set height, and keeps the maximum height `--dock-max-height`

### Requirement: The range of the dock height

The height of the dock SHALL be in the range 256 pixels to 70 percent of the window height, rounded down. When the window gets smaller, the dock SHALL keep a set height in the range of the new window. At the least height, the tab `Wishes` SHALL show the button `Undo last wish`, one line of the conversation, and the full prompt box.

#### Scenario: A drag past the range

- **WHEN** the window is 1440 by 900 pixels, and the person drags the handle `Dock height` up by 2000 pixels, then down by 2000 pixels
- **THEN** the dock is 630 pixels high after the first drag, and 256 pixels high after the second drag

### Requirement: The width of the panels

From 1200 pixels of width, while the left column shows, a splitter with the name `Panel width` SHALL be between the left column (the product panel, `Packages`, and `Settings`) and the run area. Its value SHALL be the width of the left column in pixels. ArrowLeft SHALL make the left column narrower, and ArrowRight wider. The run area SHALL take the rest of the width. The reset SHALL remove the set width.

#### Scenario: A drag of the handle

- **WHEN** the window is 1920 by 1080 pixels, and the person drags the handle `Panel width` to the left by 400 pixels
- **THEN** the left column is 400 pixels narrower, the run area is 400 pixels wider, and the stage is wider

### Requirement: The range of the panel width

The width of the left column SHALL be in the range 320 pixels to the width of the main area less 360 pixels. With no set width, the run area SHALL be 672 pixels wide. When the window gets smaller, the page SHALL keep a set width in the range of the new window.

#### Scenario: No set width

- **WHEN** the window is 1440 by 900 pixels, and the record holds no width
- **THEN** the run area is 672 pixels wide, and the handle `Panel width` has the width of the left column as its value

### Requirement: The larger stage

From 1200 pixels of width, the run area SHALL have the button `Larger stage` with `aria-pressed`. When the person presses it, the left column and the handle `Panel width` SHALL be hidden, and the run area SHALL take the full width. The left column SHALL stay mounted, so that it keeps its selection and its open panels. When the person presses it again, the left column and the handle SHALL show again with the same width.

#### Scenario: The larger stage and back

- **WHEN** an entity is selected in the product panel, and the person presses `Larger stage`, then presses it again
- **THEN** after the first press the product panel is hidden, the button has `aria-pressed` true, and the run area is as wide as the main area; after the second press the product panel shows with the same entity selected, and the button has `aria-pressed` false

### Requirement: The panels Packages and Settings fold

The panels `Packages` and `Settings` SHALL fold to their headers with the fold of the panel (see `wishem/design-system/component-catalog`, "The panel folds"). A folded panel SHALL keep its state, for example the text of a form.

#### Scenario: Two folded panels

- **WHEN** the person presses `Fold Packages` and `Fold Settings`
- **THEN** each panel shows only its header, and the product panel and the inspector get the room

### Requirement: The page keeps its layout

The page SHALL keep the height of the dock, the fold of the dock, the width of the left column, the state of `Larger stage`, and the folds of `Packages` and `Settings` in one record of the local storage of the browser, under the key `wishem.workbench.layout`. The record is for the address of the workbench (its origin). The page SHALL read the record at the load and write it after each change.

#### Scenario: A reload

- **WHEN** the window is 1440 by 900 pixels, and the person sets `Dock height` to 300 pixels, sets `Panel width` to 500 pixels, folds `Packages` and `Settings`, presses `Larger stage`, folds the dock, and reloads the page
- **THEN** the dock is folded and is 300 pixels high after `Open dock`, `Larger stage` is pressed, and after a second press of `Larger stage` the left column is 500 pixels wide and `Packages` and `Settings` are folded

### Requirement: A stored layout that is not correct

A record that is not valid JSON, or has a `version` other than 1, SHALL give the default layout. A field of the wrong type SHALL give the default of that field. When the storage is not available or refuses a write, the page SHALL keep the layout in memory and show no error.

#### Scenario: A record that is not correct

- **WHEN** the record holds `{"version":1,"dockFolded":"yes","panelWidth":500}`, and the person opens the page at 1440 by 900 pixels
- **THEN** the dock is open, and the left column is 500 pixels wide

#### Scenario: No storage

- **WHEN** each call of the local storage throws, and the person folds the dock
- **THEN** the dock is folded, and the page shows no error

### Requirement: The narrow page

Below 1200 pixels of width, the page SHALL keep its one column, with the run area above the left column. The page SHALL NOT show the handle `Panel width` or the button `Larger stage`, and a stored width or `Larger stage` SHALL have no effect. The dock fold, the handle `Dock height`, and the panel folds SHALL work.

#### Scenario: A page of 1024 pixels

- **WHEN** the record has `largerStage` true, and the person opens the page at 1024 by 700 pixels
- **THEN** the page shows one column with the product panel, there is no handle `Panel width` and no button `Larger stage`, and the handle `Dock height` works

### Requirement: The layout with a keyboard and a screen reader

Tab SHALL reach each handle and each fold button in the order of the page. Each handle SHALL have its name and its value for a screen reader (see `wishem/design-system/component-catalog`, "The splitter"). A handle SHALL NOT take the focus while it is hidden.

#### Scenario: The keyboard only

- **WHEN** the window is 1440 by 900 pixels, and the person uses only Tab and the arrow keys
- **THEN** Tab reaches `Panel width` and `Dock height`, the arrow keys move each, and a screen reader reads `Panel width, <n> pixels` and `Dock height, <n> pixels`

### Requirement: The page at the sizes of the review

The page SHALL give the editor parts and the stage their room at 1024 by 700, 1440 by 900, and 1920 by 1080 pixels. The page SHALL have a screenshot test and an axe test at each of these sizes, in light mode and in dark mode, with the dock open and with the dock folded.

#### Scenario: The editor parts at 1024 by 700

- **WHEN** the window is 1024 by 700 pixels, the dock is folded, an entity is selected, and the person scrolls the main area to the entity list
- **THEN** the entity list and the inspector together take at least 400 pixels of height in the viewport

#### Scenario: The screenshots of the page

- **WHEN** the page tests run in the pinned browser image
- **THEN** the page at each of the three sizes, with the dock open and folded, in light mode and in dark mode, matches its baseline, and the axe check finds no violation

### Requirement: The area of the workbench views is bounded

The page SHALL draw the workbench views in one area with the name `Workbench views`, above the main area. The area SHALL be as wide as the page and at most 30 percent of the window height. It SHALL scroll in both directions, and it SHALL take the focus with Tab. An area with no view SHALL take no room. The main area SHALL be at least 12rem high. With a view of any number of panels or of any height or width, the stage and the controls of the run area SHALL stay in the viewport and SHALL receive a click, with the dock open at its highest height and with the dock folded.

#### Scenario: A view that is taller and wider than the page

- **WHEN** a view of the workbench is 2000 by 2400 pixels, the window is 1280 by 720 or 1024 by 700 pixels, and the person presses `Run`
- **THEN** the area `Workbench views` is at most 30 percent of the window height and scrolls up, down, left, and right, the main area is at least 150 pixels high, the click reaches `Run`, and the stage is at least 100 pixels high
