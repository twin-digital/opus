## ADDED Requirements

### Requirement: Duplicate sends one add-entity input with the copy

`Duplicate` SHALL send one `<store>/add-entity` input to the store of the model of the panel. The entity of the input SHALL be the copy of the entity that the core gives, with IDs `e_<UUID>` and `c_<UUID>` that the page makes, and the `index` SHALL be directly after the original. One rewind of the workbench SHALL remove the copy.

#### Scenario: An entity with two components

- **WHEN** the product has the sample entity with the components `Counter` and `Color`, and the designer chooses `Duplicate` on its row
- **THEN** the page sends one `product/add-entity` input, the list shows a second entity with the same name after the first, and `state.json` holds the copy with a new entity ID, two new component IDs, and the same values

#### Scenario: A change of the copy

- **WHEN** the designer changes the field `count` of the copy to 7
- **THEN** the field `count` of the original keeps its value, in the panel and in `state.json`

#### Scenario: A link inside the entity

- **WHEN** the field `to` of a `Link` component names the `Counter` component of the same entity, and the designer duplicates the entity
- **THEN** the field `to` of the copy names the `Counter` component of the copy

#### Scenario: A rewind

- **WHEN** the designer duplicates an entity and then rewinds the workbench one input
- **THEN** the list does not show the copy, `state.json` does not hold it, and the original keeps its values

#### Scenario: A duplicate during a run

- **WHEN** the product runs, and the designer duplicates the sample entity
- **THEN** the stage shows the views of the copy, and the run does not stop

### Requirement: The copy is selected

When the outcome of the `add-entity` input of `Duplicate` is `ok` and the model of the panel holds the copy, the panel SHALL select the copy and SHALL move the focus to the row of the copy. The outcome and the change of the part can arrive in either order. After a refusal, the selection SHALL NOT change, and an alert line in `danger-text` below the header of the list SHALL show `The entity is not duplicated.` and the reason.

#### Scenario: The copy is selected

- **WHEN** the designer chooses `Duplicate` on the row of `Counter, Color`, and the store accepts the input
- **THEN** the second row `Counter, Color` is selected, the inspector shows the copy, and the focus is on its row

#### Scenario: A refusal

- **WHEN** the store refuses the `add-entity` input of `Duplicate`
- **THEN** the original stays selected, and the list shows the alert `The entity is not duplicated.` with the problem of the store

### Requirement: Each row of the entity list has a menu

Each row of the entity list SHALL have a menu with the items `Duplicate` (shortcut text `Ctrl+D`), `Remove` (shortcut text `Delete`), and `Add component`, in that order. A right click, Shift+F10, and the menu key on a row SHALL select the entity of the row and open the menu. The menu SHALL have the accessible name `Actions of <name> <short ID>`. With no input port, the menu SHALL NOT open, and the menu of the web browser SHALL stay.

#### Scenario: A right click

- **WHEN** the designer right-clicks the row of `Counter, Color`
- **THEN** the entity is selected, and the menu `Actions of Counter, Color <short ID>` shows `Duplicate`, `Remove`, and `Add component` at the pointer

#### Scenario: Escape

- **WHEN** the menu of a row is open and the designer presses Escape
- **THEN** the menu closes, no input is sent, and the focus is on that row

#### Scenario: Shift+F10

- **WHEN** the focus is on a row and the designer presses Shift+F10
- **THEN** the menu opens below the row, and the focus is on `Duplicate`

#### Scenario: No input port

- **WHEN** the page has no input port and the designer right-clicks a row
- **THEN** the menu of the entity list does not open

### Requirement: The items of the menu of a row

`Duplicate` SHALL duplicate the entity of the row. `Remove` SHALL act as `Remove entity` of the inspector: it SHALL send one `<store>/remove-entity` input at once when the removal has no impact, and SHALL show the check first when it has an impact. `Add component` SHALL move the focus to the select `Component type` of the inspector of the entity.

#### Scenario: Remove with an impact

- **WHEN** the field `to` of a `Link` component of a different entity names the entity, and the designer chooses `Remove` in the menu of its row
- **THEN** the check of the entity opens in the inspector, and the focus is on `Cancel`

#### Scenario: Add component

- **WHEN** the designer chooses `Add component` in the menu of a row
- **THEN** the focus is on the select `Component type` of the inspector of that entity, and no input is sent

### Requirement: The arrow keys move the selection of the entity list

When the focus is on a row of the entity list, ArrowDown and ArrowUp SHALL select the next and the previous row that the list shows, and SHALL move the focus to it. Home and End SHALL select the first and the last row that the list shows. On the last row ArrowDown, and on the first row ArrowUp, SHALL do nothing. Each of these keys SHALL NOT scroll the page.

#### Scenario: ArrowDown

- **WHEN** the list shows three entities, the focus is on the first row, and the designer presses ArrowDown
- **THEN** the second entity is selected, the inspector shows it, and the focus is on its row

#### Scenario: End and Home

- **WHEN** the focus is on the first of three rows, and the designer presses End and then Home
- **THEN** after End the third entity is selected with the focus on its row, and after Home the first entity is selected with the focus on its row

### Requirement: Delete and Ctrl+D act on the row with the focus

When the focus is on a row of the entity list, Delete SHALL select the entity of the row and act as `Remove` of its menu, and Ctrl+D SHALL select the entity of the row and act as `Duplicate`. Ctrl+D SHALL NOT start the action of the web browser. With no input port, Delete and Ctrl+D SHALL do nothing.

#### Scenario: Delete with no impact

- **WHEN** the focus is on the row of an entity that no field names, and the designer presses Delete
- **THEN** the page sends one `product/remove-entity` input, and no check opens

#### Scenario: Ctrl+D

- **WHEN** the focus is on the row of `Counter, Color`, and the designer presses Ctrl+D
- **THEN** the page sends one `product/add-entity` input with the copy, and the web browser adds no bookmark

### Requirement: A key of the entity list acts only on a row of the list

ArrowUp, ArrowDown, Home, End, Delete, Ctrl+D, Shift+F10, and the menu key SHALL act on the entity list only when the focus is on a row of the list. In a different place of the page, each of these keys SHALL keep its own action.

#### Scenario: Delete in a text box of the inspector

- **WHEN** the focus is in a string field of the inspector, after the second character of `Hero`, and the designer presses Delete
- **THEN** the field shows `Heo`, and the page sends no `remove-entity` input

### Requirement: The style guide shows the menu of a row of the entity list

The style guide SHALL show the entity list with the menu of a row open, in light and in dark, with a screenshot test and an axe test for each theme. The style guide SHALL also show the list narrow (390 pixels) with the open menu, a row with an item highlighted, and the list with no input port (the menu disabled). The closed menu is the rows with no open menu.

#### Scenario: The specimen

- **WHEN** a person opens the section of the product panel of the style guide
- **THEN** it shows the entity list with the open menu `Duplicate`, `Remove`, and `Add component`, in light and in dark, and the axe test of each theme finds no violation

#### Scenario: An item highlighted

- **WHEN** the pointer is on `Duplicate` in the open menu of the specimen
- **THEN** the background of `Duplicate` differs from the background of `Remove`

#### Scenario: No input port

- **WHEN** a person opens the specimen of the list with no input port
- **THEN** the rows show no open menu, and the menu of a row is disabled

### Requirement: The focus after a removal from the entity list

After the removal of an entity with `Remove` of the menu of its row or with Delete, the list SHALL select the entity that is now at the same place, else the last entity, and the focus SHALL go to its row. With no entity left, the focus SHALL go to `Create entity`. A removal with `Remove entity` of the inspector keeps the focus rule of the inspector.

#### Scenario: Delete on the first of three rows

- **WHEN** the list has three entities, and the designer presses Delete on the first row, and the removal has no impact
- **THEN** the list has two entities, the entity that was second is selected, and the focus is on its row

#### Scenario: Delete on the last entity

- **WHEN** the list has one entity, and the designer presses Delete on its row, and the removal has no impact
- **THEN** the list shows `No entities yet.`, and the focus is on `Create entity`

## MODIFIED Requirements

### Requirement: The focus of the check

When the check opens, the focus SHALL go to `Cancel`. `Cancel` and Escape SHALL close the check, send nothing, and put the focus on the remove button that opened it. When `Remove` of the menu of a row or Delete on a row opened the check, the focus SHALL go to that row.

#### Scenario: Escape

- **WHEN** the check of a component is open and the designer presses Escape
- **THEN** the check closes, no input is sent, and the focus is on the button `Remove` of that component

#### Scenario: Escape in a check that Delete opened

- **WHEN** the designer presses Delete on the row of an entity that a field of a different entity names, and then presses Escape in the check
- **THEN** the check closes, no input is sent, and the focus is on the row of the entity
