# Spec Delta

## ADDED Requirements

### Requirement: The height of the area of the views

While the area `Workbench views` shows a view, a splitter with the name `Views height` SHALL be below the area, across the full width. Its value SHALL be the maximum height of the area in pixels: the set height, else 30 percent of the window height, rounded down. ArrowDown and a drag down SHALL make the area higher, and ArrowUp and a drag up lower. A set height SHALL replace the maximum of 30 percent. The reset SHALL remove the set height.

#### Scenario: A drag of the handle

- **WHEN** the window is 1440 by 900 pixels, the area shows a view of 448 by 2000 pixels, the area has no set height, and the person drags the handle `Views height` down by 200 pixels
- **THEN** the area is 470 pixels high, and the handle has the value 470

#### Scenario: A double click

- **WHEN** the window is 1440 by 900 pixels, the area has a set height of 470 pixels, and the person double clicks the handle `Views height`
- **THEN** the area has no set height, the area is at most 270 pixels high, and the handle has the value 270

#### Scenario: A panel with a preview

- **WHEN** the window is 1440 by 900 pixels, the dock is folded, the area shows a view of one panel of 448 by 512 pixels, and the person presses End on the handle `Views height`
- **THEN** the area shows the full panel with no scroll, the main area is at least 12rem high, and a click reaches `Run`

#### Scenario: An area with no view

- **WHEN** the area `Workbench views` shows no view
- **THEN** the area takes no room, and the page has no handle `Views height`

### Requirement: The range of the views height

The set height of the area of the views SHALL be in the range 96 pixels to 70 percent of the window height, rounded down. When the window gets smaller, the page SHALL keep a set height in the range of the new window. The area SHALL NOT be higher than its content. When the page has no room for the area at its height, the area SHALL give its height first, so that the main area keeps at least 12rem.

#### Scenario: A drag past the range

- **WHEN** the window is 1440 by 900 pixels, the area shows a view of 448 by 2000 pixels, and the person drags the handle `Views height` down by 2000 pixels, then up by 2000 pixels
- **THEN** the area is 630 pixels high after the first drag, and 96 pixels high after the second drag

#### Scenario: A short view

- **WHEN** the area has a set height of 600 pixels, and its view is 120 pixels high
- **THEN** the area is 120 pixels high, and the handle `Views height` has the value 600

#### Scenario: A high area and a high dock

- **WHEN** the window is 1024 by 700 pixels, the area shows a view of 448 by 2000 pixels with a set height of 490 pixels, and the dock is open at its highest height
- **THEN** the main area is at least 12rem high, and a click reaches `Run`

## MODIFIED Requirements

### Requirement: The area of the workbench views is bounded

The page SHALL draw the workbench views in one area with the name `Workbench views`, above the main area. The area SHALL be as wide as the page. It SHALL be at most 30 percent of the window height, or at most its set height (see "The height of the area of the views"). It SHALL scroll in both directions, and it SHALL take the focus with Tab. An area with no view SHALL take no room. The main area SHALL be at least 12rem high. With a view of any number of panels or of any height or width, the stage and the controls of the run area SHALL stay in the viewport and SHALL receive a click, with the dock open at its highest height and with the dock folded, at each views height.

#### Scenario: A view that is taller and wider than the page

- **WHEN** a view of the workbench is 2000 by 2400 pixels, the window is 1280 by 720 or 1024 by 700 pixels, the area has no set height, and the person presses `Run`
- **THEN** the area `Workbench views` is at most 30 percent of the window height and scrolls up, down, left, and right, the main area is at least 150 pixels high, the click reaches `Run`, and the stage is at least 100 pixels high

#### Scenario: A view that is taller than the page at the highest views height

- **WHEN** a view of the workbench is 2000 by 2400 pixels, the window is 1280 by 720 or 1024 by 700 pixels, the person presses End on the handle `Views height`, and the person presses `Run`, with the dock open at its highest height and with the dock folded
- **THEN** the main area is at least 150 pixels high, the click reaches `Run`, and the stage is at least 100 pixels high

### Requirement: The page keeps its layout

The page SHALL keep the height of the dock, the fold of the dock, the width of the left column, the state of `Larger stage`, the folds of `Packages` and `Settings`, and the height of the area of the views in one record of the local storage of the browser, under the key `wishem.workbench.layout`. The record is for the address of the workbench (its origin). The page SHALL read the record at the load and write it after each change.

#### Scenario: A reload

- **WHEN** the window is 1440 by 900 pixels, and the person sets `Dock height` to 300 pixels, sets `Panel width` to 500 pixels, sets `Views height` to 400 pixels, folds `Packages` and `Settings`, presses `Larger stage`, folds the dock, and reloads the page
- **THEN** the dock is folded and is 300 pixels high after `Open dock`, `Views height` has the value 400, `Larger stage` is pressed, and after a second press of `Larger stage` the left column is 500 pixels wide and `Packages` and `Settings` are folded

### Requirement: The narrow page

Below 1200 pixels of width, the page SHALL keep its one column, with the run area above the left column. The page SHALL NOT show the handle `Panel width` or the button `Larger stage`, and a stored width or `Larger stage` SHALL have no effect. The dock fold, the handle `Dock height`, the handle `Views height`, and the panel folds SHALL work.

#### Scenario: A page of 1024 pixels

- **WHEN** the record has `largerStage` true, and the person opens the page at 1024 by 700 pixels
- **THEN** the page shows one column with the product panel, there is no handle `Panel width` and no button `Larger stage`, and the handles `Dock height` and `Views height` work

### Requirement: The layout with a keyboard and a screen reader

Tab SHALL reach each handle and each fold button in the order of the page. Each handle SHALL have its name and its value for a screen reader (see `wishem/design-system/component-catalog`, "The splitter"). A handle SHALL NOT take the focus while it is hidden.

#### Scenario: The keyboard only

- **WHEN** the window is 1440 by 900 pixels, and the person uses only Tab and the arrow keys
- **THEN** Tab reaches `Views height`, `Panel width`, and `Dock height` in this order, the arrow keys move each, and a screen reader reads `Views height, <n> pixels`, `Panel width, <n> pixels`, and `Dock height, <n> pixels`
