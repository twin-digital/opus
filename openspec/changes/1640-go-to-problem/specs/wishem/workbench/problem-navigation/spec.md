# Spec Delta

## Purpose

Defines how a row of the problems panel leads to its thing: the selection of a row, the keyboard of the rows, the place of each kind of row, the line below the table, the copy action, and the marks of a thing with a problem.

## ADDED Requirements

### Requirement: A row goes to its thing

A click on a row, or Enter or Space on a row that has the focus, SHALL select the row and show its place on the page. The focus SHALL stay on the row. The selected row SHALL stay selected while the list holds the same problem, and SHALL leave the selection when the problem leaves the list.

#### Scenario: A row of an entity

- **WHEN** the panel has a row with the thing of the kind `entity` of the entity `Counter, Color`, and a person clicks the row
- **THEN** the select Model shows `Product`, the entity list has `Counter, Color` as the current item, and the inspector shows it

#### Scenario: The row leaves

- **WHEN** a row is selected, and its problem leaves the list
- **THEN** no row is selected, and the line below the table leaves

### Requirement: The place of each kind of row

The page SHALL find the place of a row in this order:

1. A row of the source `script`, `run`, or `task` with a line, whose file is a code file of the scripts folder, or a row of the source `view` with a line, whose file is a code file of the views folder: the tab `Code` of the component type of the file, with the file and the line.
2. A thing with an entity (`entity`, `component`, `field`): the entity in the product panel, with the component or the field marked.
3. A thing of the kind `asset`: the asset in the asset list, marked.
4. A thing of the kind `component-type`: the panel of the component type, also when no entity uses it.
5. A thing of the kind `script` or `view`: the tab `Code` of its component type, with its file.
6. No thing, and a code file of the scripts folder or of the views folder: the tab `Code` of the component type that the sidecar of the file names.
7. Each other row has no place.

The component type of a code file SHALL come from the thing, else from `componentType` of its sidecar (`<name>.script.json` or `<name>.view.json`).

#### Scenario: A fault of a run with a line

- **WHEN** a person clicks a row of the source `run` with the file `Count.ts`, the line 3, and the thing of a component of `Counter`
- **THEN** the panel of the component type `Counter` shows the tab `Code` with `scripts/Count.ts`, and line 3 is in view and marked

#### Scenario: A view file with a line and no thing

- **WHEN** a person clicks a row of the source `view` with the file `Count.tsx` and the line 2
- **THEN** the panel of `Counter` shows the tab `Code` with `views/Count.tsx`, and line 2 is in view and marked

#### Scenario: A field

- **WHEN** a person clicks a row with the thing of the kind `field` of the field `Count` of the component `Counter` of an entity
- **THEN** the inspector shows the entity, and the row of the field `Count` is in view and marked

#### Scenario: A component type that no entity uses

- **WHEN** a person clicks a row with the thing of the kind `component-type` of the type `Unused`, which no entity uses
- **THEN** the panel of the component type `Unused` opens and shows `No entity`

### Requirement: The line below the table

For a selected row, the panel SHALL show a line below the table in a status region: `Shown in the product panel: <label>`, `Shown in the assets: <label>`, or `Shown in the component type: <label>` when the row has a place; `<label> is not on the page now.` when the thing of the row, or its file, is not in the product or the code now; `This problem has no place on the page.` when the row has no place. `<label>` SHALL be the label of the thing, else the file with the line. The page SHALL NOT fail for a thing that is not on the page.

#### Scenario: A removed entity

- **WHEN** the entity of a row was removed, and a person clicks the row
- **THEN** the line says `Entity e_99969ed3 is not on the page now.`, and the page shows no error

### Requirement: Copy location

The line of a selected row with a file SHALL have the button `Copy location`. It SHALL put `<file>:<line>` on the clipboard, or `<file>` when the row has no line, and show `Copied <text>.`. When the clipboard refuses, it SHALL show `The location cannot be copied.`. The page SHALL open no program of the computer, and no text SHALL hold an absolute path.

#### Scenario: A state.json with no thing

- **WHEN** a person clicks the row of `state.json` at line 3 with no thing, and presses `Copy location`
- **THEN** the line says `This problem has no place on the page.`, and the clipboard holds `state.json:3`

### Requirement: The rows with a keyboard

Tab SHALL move the focus to one row of the table: the row that had the focus last, else the selected row, else the first row. Up and Down SHALL move the focus one row, and Home and End to the first and the last row, with no selection. Tab SHALL then move the focus out of the table.

#### Scenario: The keyboard only

- **WHEN** a person presses Tab until a row has the focus, presses Down, and presses Enter
- **THEN** the second row is selected and its thing shows, and the next Tab moves the focus out of the table

### Requirement: A go-to marks its target

The component, the field, the asset, or the line of a go-to SHALL show a mark in the role of the severity of the row, and SHALL scroll into view. The mark SHALL stay until the next go-to, a change of the selected entity, a close of the component type panel, or a change of the select Model.

#### Scenario: A second go-to

- **WHEN** a person goes to the field `Count`, and then to the field `Color` of another component
- **THEN** only the field `Color` shows the mark

### Requirement: A thing with a problem shows a mark

An item of the entity list SHALL show the badge `Error` (danger) or `Warning` (warning) for the highest severity of the rows whose thing has its entity. The tab `Code` of a component type panel SHALL show the same badge for the rows whose place is a file of that type. A row of the severity `message` SHALL give no mark. The badge `Script error` SHALL stay. The mark SHALL leave when its rows leave the list.

#### Scenario: An entity with an error

- **WHEN** the list holds an error and a warning with the entity `Counter, Color`
- **THEN** its item shows the badge `ERROR` and no badge `WARNING`, and the accessible name of the item holds `Error`

#### Scenario: The rows leave

- **WHEN** the rows of the entity leave the list
- **THEN** the item shows no badge `ERROR`
