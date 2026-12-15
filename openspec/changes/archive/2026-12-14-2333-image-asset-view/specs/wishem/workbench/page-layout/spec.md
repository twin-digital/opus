## MODIFIED Requirements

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

## ADDED Requirements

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
