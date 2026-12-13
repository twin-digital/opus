## MODIFIED Requirements

### Requirement: The tab of a tool

Each top-level entity of the workbench model that draws at least one view, that has no view of a built-in component type, and that is not a pipeline entity SHALL have one tab. A pipeline entity is an entity with an enabled component of the stage type `Result`. The tab panel SHALL draw only that entity and the entities that it holds. The name of the tab SHALL be the value of the `Name` field of the entity, else the label of the component type of its first drawn component.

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

- **WHEN** the workbench model has a pipeline entity with a `File` stage and the result stage, whose views come with Wishem
- **THEN** the app bar line draws no view of that entity
