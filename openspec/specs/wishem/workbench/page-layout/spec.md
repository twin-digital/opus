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

From 1200 pixels of width, while the left column shows, a splitter with the name `Panel width` SHALL be between the left column (the tab list `Workbench` and its panel) and the run area. Its value SHALL be the width of the left column in pixels. ArrowLeft SHALL make the left column narrower, and ArrowRight wider. The run area SHALL take the rest of the width. The reset SHALL remove the set width.

#### Scenario: A drag of the handle

- **WHEN** the window is 1920 by 1080 pixels, and the person drags the handle `Panel width` to the left by 400 pixels
- **THEN** the left column is 400 pixels narrower, the run area is 400 pixels wider, and the stage is wider

### Requirement: The range of the panel width

The width of the left column SHALL be in the range 320 pixels to the width of the main area less 360 pixels. With no set width, the run area SHALL be 672 pixels wide. When the window gets smaller, the page SHALL keep a set width in the range of the new window.

#### Scenario: No set width

- **WHEN** the window is 1440 by 900 pixels, and the record holds no width
- **THEN** the run area is 672 pixels wide, and the handle `Panel width` has the width of the left column as its value

### Requirement: The larger stage

From 1200 pixels of width, the run area SHALL have the button `Larger stage` with `aria-pressed`. When the person presses it, the left column and the handle `Panel width` SHALL be hidden, and the run area SHALL take the full width. The left column SHALL stay mounted, so that it keeps its selected tab, its selection, its open panels, and the values of each tab. When the person presses it again, the left column and the handle SHALL show again with the same width.

#### Scenario: The larger stage and back

- **WHEN** an entity is selected in the product panel, and the person presses `Larger stage`, then presses it again
- **THEN** after the first press the product panel is hidden, the button has `aria-pressed` true, and the run area is as wide as the main area; after the second press the product panel shows with the same entity selected, and the button has `aria-pressed` false

#### Scenario: The larger stage with a tool tab

- **WHEN** the tab `Mirror` is selected with a typed value, and the person presses `Larger stage` two times
- **THEN** after the second press `Mirror` is selected and its field holds the typed value

### Requirement: The page keeps its layout

The page SHALL keep the height of the dock, the fold of the dock, the width of the left column, the state of `Larger stage`, and the selected tab of the tab list `Workbench` in one record of the local storage of the browser, under the key `wishem.workbench.layout`. The record is for the address of the workbench (its origin). The page SHALL read the record at the load and write it after each change. While the stored tab does not exist, the page SHALL show `Game` and keep the stored tab.

#### Scenario: A reload

- **WHEN** the window is 1440 by 900 pixels, and the person sets `Dock height` to 300 pixels, sets `Panel width` to 500 pixels, selects the tab `Packages`, presses `Larger stage`, folds the dock, and reloads the page
- **THEN** the dock is folded and is 300 pixels high after `Open dock`, `Larger stage` is pressed, and after a second press of `Larger stage` the left column is 500 pixels wide and `Packages` is selected

#### Scenario: A stored tool tab

- **WHEN** the tab `Mirror` is selected, and the person reloads the page
- **THEN** `Mirror` is selected when its view has loaded

### Requirement: A stored layout that is not correct

A record that is not valid JSON, or has a `version` other than 1, SHALL give the default layout. A field of the wrong type SHALL give the default of that field. When the storage is not available or refuses a write, the page SHALL keep the layout in memory and show no error.

#### Scenario: A record that is not correct

- **WHEN** the record holds `{"version":1,"dockFolded":"yes","panelWidth":500}`, and the person opens the page at 1440 by 900 pixels
- **THEN** the dock is open, and the left column is 500 pixels wide

#### Scenario: No storage

- **WHEN** each call of the local storage throws, and the person folds the dock
- **THEN** the dock is folded, and the page shows no error

### Requirement: The narrow page

Below 1200 pixels of width, the page SHALL keep its one column, with the run area above the left column. The left column SHALL have the same tab list, tabs, and menu `More`. The page SHALL NOT show the handle `Panel width` or the button `Larger stage`, and a stored width or `Larger stage` SHALL have no effect. The dock fold and the handle `Dock height` SHALL work.

#### Scenario: A page of 1024 pixels

- **WHEN** the record has `largerStage` true, and the person opens the page at 1024 by 700 pixels
- **THEN** the page shows one column with the product panel, there is no handle `Panel width` and no button `Larger stage`, and the handle `Dock height` works

#### Scenario: Each tab in a narrow page

- **WHEN** the window is 800 by 700 pixels, and the person selects each tab of the tab list `Workbench` in turn
- **THEN** each tab panel shows as wide as the column with no horizontal scroll of the page, and each control of the panel takes a click

### Requirement: The layout with a keyboard and a screen reader

Tab SHALL reach each handle, the selected tab of the tab list `Workbench`, the button `More` when it shows, and each fold button in the order of the page. Each handle SHALL have its name and its value for a screen reader (see `wishem/design-system/component-catalog`, "The splitter"). A handle SHALL NOT take the focus while it is hidden.

#### Scenario: The keyboard only

- **WHEN** the window is 1440 by 900 pixels, and the person uses only Tab and the arrow keys
- **THEN** Tab reaches `Panel width` and `Dock height`, the arrow keys move each, and a screen reader reads `Panel width, <n> pixels` and `Dock height, <n> pixels`

#### Scenario: The tabs with the keyboard

- **WHEN** the focus is on the selected tab `Game`, and the person presses ArrowRight
- **THEN** the next tab in the tab list has the focus and is selected

### Requirement: The page at the sizes of the review

The page SHALL give the editor parts and the stage their room at 1024 by 700, 1440 by 900, and 1920 by 1080 pixels. The page SHALL have a screenshot test and an axe test at each of these sizes, in light mode and in dark mode, with the dock open and with the dock folded.

#### Scenario: The editor parts at 1024 by 700

- **WHEN** the window is 1024 by 700 pixels, the dock is folded, an entity is selected, and the person scrolls the main area to the entity list
- **THEN** the entity list and the inspector together take at least 400 pixels of height in the viewport

#### Scenario: The screenshots of the page

- **WHEN** the page tests run in the pinned browser image
- **THEN** the page at each of the three sizes, with the dock open and folded, in light mode and in dark mode, matches its baseline, and the axe check finds no violation

### Requirement: The tabs of the left column

The left column SHALL be a tab list with the name `Workbench` and the panel of the selected tab. The tabs SHALL be `Game` first, then one tab for each tool in the order of the entities, then one tab for each open image asset in the order in which they were opened, then `Packages` and `Settings`. `Game` SHALL hold the product panel and the component type panel. At the first load, `Game` SHALL be selected. The page SHALL have no area `Workbench views`.

#### Scenario: A project with no custom tool

- **WHEN** the workbench model has only the app bar entity, and the person opens the page at 1440 by 900 pixels
- **THEN** the tab list `Workbench` has the tabs `Game`, `Packages`, and `Settings`, `Game` is selected and shows the entity list, and the page has no element with the name `Workbench views`

#### Scenario: An asset in Game

- **WHEN** the person selects an asset in the asset list of `Game`
- **THEN** the inspector of the asset shows in `Game`, and its edits send the same inputs as before

#### Scenario: A tool and two open images

- **WHEN** the model has the tool `Mirror`, and the person opened the images `ship` and then `hero`
- **THEN** the tab list has `Game`, `Mirror`, `ship`, `hero`, `Packages`, and `Settings`, in this order

### Requirement: The tab of a tool

Each top-level entity of the workbench model that draws at least one view, that has no view of a built-in component type, and that is not a pipeline entity SHALL have one tab. A pipeline entity is an entity with an enabled component of the type `Pipeline`. The tab panel SHALL draw only that entity and the entities that it holds. The name of the tab SHALL be the value of the `Name` field of the entity, else the label of the component type of its first drawn component.

#### Scenario: A tool of two entities

- **WHEN** the entity `Mirror` (a `Name` field with `Mirror`) has a view, and holds the entity `Preview` through a reference field of its prop map
- **THEN** the page has one tab `Mirror`, and its panel draws `Mirror` with `Preview` inside it

#### Scenario: A tool with no name

- **WHEN** an entity with no `Name` field has one component of the type `Generator` with a view
- **THEN** its tab has the name `Generator`

#### Scenario: A model from before the tabs

- **WHEN** the project of the mode `project-views` (the view `Note` of the project folder) opens
- **THEN** the page has a tab `Note`, and the view of `Note` draws in that tab and nowhere else

#### Scenario: A pipeline entity

- **WHEN** the workbench model has a pipeline entity with a stage of the type `Flip`, which has a view of the project
- **THEN** the page has no tab for that entity

### Requirement: A new tool selects its tab

When a tool tab appears whose ID is not in the seen list of the session (the IDs of the entities of the first model read and of each later tool tab, less each ID that left the model), the page SHALL select that tab. When nextSeenTools selects a tab, that tab is selected and written as `tab` in the layout record, in place of the stored tab; the stored tab applies only when nextSeenTools selects no tab.

#### Scenario: A wish makes a tool

- **WHEN** `Game` is selected, and a wish adds the workbench entity `Mirror` with a view, and the view write reloads the page
- **THEN** the page has the tab `Mirror`, and `Mirror` is selected

#### Scenario: A tool that comes back

- **WHEN** an undo removes `Mirror` and a redo restores it
- **THEN** `Mirror` is selected

### Requirement: The tool tabs over a reload and a removal

A reload SHALL keep what "A new tool selects its tab" uses of the session. When the selected tool tab goes away, the page SHALL select `Game`.

#### Scenario: An undo removes the tool

- **WHEN** the tab `Mirror` is selected, and the person undoes the wish that made it
- **THEN** the page has no tab `Mirror`, and `Game` is selected

### Requirement: A change of tab keeps the state of each tab

Each tab panel SHALL stay mounted while its tab exists, and only the panel of the selected tab SHALL show. A change of the tab SHALL keep the selection of `Game`, the open component type panel, and each value that a person typed and did not send.

#### Scenario: A typed value

- **WHEN** the person types `12` in a text field of the tool `Mirror` and does not send it, selects `Game`, and selects `Mirror` again
- **THEN** the field holds `12`

#### Scenario: The selection of Game

- **WHEN** an entity is selected in `Game`, and the person selects `Mirror` and then `Game`
- **THEN** the same entity is selected, and the inspector shows it

### Requirement: A tab panel scrolls by itself

From 1200 pixels of width, the tab list SHALL stay at the top of the left column, and the panel of the selected tab SHALL take the rest of the height of the column and SHALL scroll by itself in both directions. A tool panel SHALL be the containing block of the `fixed` and `absolute` elements of its views. The run area SHALL not move when a tab panel scrolls.

#### Scenario: A tall tool

- **WHEN** the window is 1440 by 900 pixels, the tool `Tall` is 448 by 2400 pixels, `Tall` is selected, and the person scrolls its panel to the end
- **THEN** the end of `Tall` shows, the tab list stays in view, the stage keeps its place and size, and a click reaches `Run`

#### Scenario: A floating element of a tool

- **WHEN** the view of the tool `Float` has an element with `position: fixed; inset: 0`, and `Float` is selected
- **THEN** no point outside the tool panel is covered, and the tab list, `Run`, the field `Wish`, and `Open dock` take a click, with the dock open and folded

### Requirement: The menu More

When the tabs do not fit in the width of the tab list, the tool tabs that do not fit SHALL go into a menu button `More` at the end of the tab list, from the last tool tab back. `Game`, `Packages`, `Settings`, and the selected tab SHALL stay in the tab list. A choice in the menu SHALL select that tab, put it in the tab list, and move the focus to it.

#### Scenario: Eight tools in a narrow column

- **WHEN** the left column is 520 pixels wide, and the model has eight tools
- **THEN** the tab list shows `Game`, the tools that fit, `Packages`, `Settings`, and `More`; the menu `More` lists each other tool in the order of the entities

#### Scenario: More with the keyboard

- **WHEN** the focus is on `More`, and the person presses Enter, ArrowDown, and Enter
- **THEN** the menu opens, the second item of the menu has the highlight, the menu closes, the tab of that item is selected and in the tab list, and it has the focus

### Requirement: A view that fails stays in its tab

A view of a tool that throws or that cannot load SHALL show its view error in the panel of its tab. The other tabs SHALL work.

#### Scenario: A tool that throws

- **WHEN** the view of the tool `Broken` throws at each draw, and the person selects `Broken`, then `Game`, then `Mirror`
- **THEN** the panel of `Broken` shows the view error, `Game` shows the entity list, and `Mirror` draws its view

### Requirement: The app bar line

The top-level entities that have a view of a component type with a built-in view of the workbench, and that are not pipeline entities, SHALL draw in one line above the main area, across the full width, with no tab. An entity in this line SHALL have no tab. With no such entity, the line SHALL take no room. The line SHALL be at most 30% of the viewport height, SHALL scroll by itself, and SHALL contain each fixed element of its views.

#### Scenario: The app bar

- **WHEN** the base workbench model opens at 1440 by 900 pixels
- **THEN** the app bar shows the title above the main area, and no tab has the name of the app bar

#### Scenario: A project view of the app bar that floats and is tall

- **WHEN** a project view of `AppBar` has a fixed element and a 2000-pixel element, and the person opens the page
- **THEN** the line is at most 30% of the viewport height and scrolls by itself, and the fixed element covers nothing outside the line

#### Scenario: A pipeline entity with built-in views

- **WHEN** the workbench model has a pipeline entity with a `File` stage, whose view comes with Wishem, and a pipeline component
- **THEN** the app bar line draws no view of that entity

### Requirement: The tabs of the open image assets

The page SHALL keep a list of the open image assets. `Edit image` SHALL add the asset to the list when the list does not hold it, and SHALL select its tab. The name of an image tab SHALL be the label of the asset. Each image tab SHALL have the button `Close <name>`, and `Delete` on the tab SHALL also close it.

#### Scenario: Open the same asset two times

- **WHEN** the tab `hero` is open, and the person selects `hero` in `Game` and presses `Edit image`
- **THEN** the tab list has one tab `hero`, and it is selected

### Requirement: An image tab closes

A close of an image tab SHALL remove the asset from the list of the open image assets and SHALL move the focus to the tab at its place. The tab of an asset that leaves the model SHALL close, and `Game` SHALL be selected when that tab was selected.

#### Scenario: A close

- **WHEN** the tabs `ship` and `hero` are open, `ship` is selected, and the person presses `Close ship`
- **THEN** the tab `ship` is gone, and the tab `hero` is selected and has the focus

#### Scenario: A removed asset

- **WHEN** the tab `hero` is selected, and a wish removes the asset `hero`
- **THEN** the tab is gone, and `Game` is selected

### Requirement: The image tabs over a reload, and in the menu More

The layout record SHALL hold the open image assets in their order and the selected stage of each. A reload SHALL give the same image tabs, the same selected tab, and the same selected stage. A record that names an asset that the model does not have SHALL give no tab for it. The menu `More` SHALL take the image tabs that do not fit in the tab list, as it takes the tool tabs, from the last image tab back and before the tool tabs.

#### Scenario: A reload

- **WHEN** the tabs `block` and `hero` are open, `hero` is selected with its stage `File` selected, and the person reloads the page
- **THEN** the two tabs are open, `hero` is selected, and its row `File` is selected

#### Scenario: Many open images

- **WHEN** the left column is 520 pixels wide, and eight images are open
- **THEN** the tab list shows `Game`, the image tabs that fit, the selected tab, `Packages`, `Settings`, and `More`, and the menu `More` lists the other image tabs

### Requirement: The panel of an image tab scrolls in two parts

From 720 pixels of width of the left column, the head of an image tab SHALL stay at the top, and the list of the stages and the panel of the stage SHALL each scroll by itself. The panel of the stage SHALL be the containing block of the `fixed` and `absolute` elements of the view of a stage.

#### Scenario: A tall view of a stage

- **WHEN** the view of the selected stage is 2400 pixels tall, and the person scrolls its panel to the end
- **THEN** the head of the tab and the list of the stages stay in view

### Requirement: The page keeps the state of Selection outline

The page SHALL keep the state of `Selection outline` in the layout record of "The page keeps its layout", in the field `hideOutline`, and SHALL read it at the load. A record with no such field, or a field that is not a boolean, SHALL give the outline on.

#### Scenario: The outline off over a reload

- **WHEN** the person presses `Selection outline` so that it is not pressed, and reloads the page
- **THEN** `Selection outline` is not pressed, and after the person selects the coin, the stage shows no outline

#### Scenario: A record with no field for the outline

- **WHEN** the record holds `{"version":1,"dockFolded":false,"largerStage":false}`, and the person opens the page
- **THEN** `Selection outline` is pressed
