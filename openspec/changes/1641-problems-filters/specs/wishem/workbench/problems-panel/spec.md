# Spec Delta

## MODIFIED Requirements

### Requirement: The order of the rows

At the load of the page, the rows SHALL be in this order: errors, then warnings, then messages; in one severity, by the file, with the rows that have no file last; in one file, by the line, with the rows that have no line first; then by the message. Each comparison of text SHALL use the order of the code points. This order SHALL be the sort by the column `Severity`, ascending.

#### Scenario: Mixed rows

- **WHEN** the list holds a message, a warning of `state.json`, an error of `state.json` at line 9, and an error of `definitions/a.json` at line 2
- **THEN** the rows are the error of `definitions/a.json`, the error of `state.json`, the warning, and the message

#### Scenario: The start sort

- **WHEN** a person opens the workbench page and selects the tab `Problems`
- **THEN** the header `Severity` shows the ascending sort, also to a screen reader

### Requirement: The panel has a limit of rows

The panel SHALL show at most 100 rows. When the filters or the limit show fewer rows than the list holds, the panel SHALL show the line `<shown> of <count> shown.` above the table. The counts of the tab SHALL count each problem of the list.

#### Scenario: More rows than the limit

- **WHEN** the list holds 130 problems, and no filter hides a row
- **THEN** the table shows the first 100 rows of the order, and the line `100 of 130 shown.`

## ADDED Requirements

### Requirement: The severity filters

The panel SHALL have the toggle buttons `Errors`, `Warnings`, and `Messages`. Each button SHALL show the number of the problems of its severity in the list, and SHALL be pressed at the load of the page. While a button is not pressed, the table SHALL show no row of its severity.

#### Scenario: Only the errors

- **WHEN** the list holds 2 errors, 3 warnings, and 1 message, and a person presses `Warnings` and `Messages`
- **THEN** the buttons show the counts 2, 3, and 1, the table shows the 2 errors, and the line `2 of 6 shown.` shows

### Requirement: The text filter

The panel SHALL have the text box `Filter problems`. When its text is not empty after a trim, the table SHALL show only the rows that hold the text in the message, the file, or the label of the thing. Upper case and lower case SHALL be equal.

#### Scenario: A text

- **WHEN** a person types `COIN`, and one row has `coin` in its message, one in its file, and one in the label of its thing
- **THEN** the table shows these three rows only

### Requirement: The filter of the selected entity

While the toggle button `Selected entity only` is pressed, the table SHALL show only the rows of the selected entity of the product: a row whose thing has that entity; a row whose thing is a component type, a script, or a view of a component type of a component of the entity; a row with no thing whose place is the code of such a type. A different selection SHALL change the rows.

#### Scenario: Two entities

- **WHEN** `Selected entity only` is pressed, and a person selects an entity, and then selects a second entity with other problems
- **THEN** the table shows the rows of the first entity and its component types, and then the rows of the second entity

### Requirement: No row matches the filters

When the list holds rows and the filters show none, the panel SHALL show `No problem matches the filters.`, or `No entity of the product is selected.` when `Selected entity only` is pressed with no selected entity of the product, and the button `Clear filters`. It SHALL NOT show `No problems.` or a table.

#### Scenario: A text that no row holds

- **WHEN** a person types `zzz`
- **THEN** the panel shows `No problem matches the filters.` and `Clear filters`, and no table

### Requirement: Clear filters

While a filter hides rows, the shown line SHALL have the button `Clear filters`. It SHALL press each severity button, empty the text box, and release `Selected entity only`. It SHALL keep the sort, and SHALL move the focus to the text box.

#### Scenario: Each filter on

- **WHEN** `Warnings` is not pressed, the text box holds `coin`, `Selected entity only` is pressed, the column `File` is sorted, and a person presses `Clear filters`
- **THEN** each row of the list shows, sorted by `File`, and the shown line leaves

### Requirement: The sort by a column

A click on a column header, or Enter or Space on it, SHALL sort the rows by that column, ascending. Each next click on the same header SHALL turn the order. A row with no value in the column SHALL be last in both orders. Rows with equal values SHALL keep the order of the load. The sorted header SHALL show the direction, also to a screen reader.

#### Scenario: The column File

- **WHEN** a person clicks the header `File`, and then clicks it again
- **THEN** the rows are by file in code-point order, then in the other order, and the header shows `ascending`, then `descending`, to a screen reader

### Requirement: The count does not follow the filters

The counts of the tab `Problems` and of the severity buttons SHALL count each problem of the list, also while a filter hides rows.

#### Scenario: A filter on

- **WHEN** the list holds 2 errors and 3 warnings, and a person presses `Errors`
- **THEN** the tab shows `2 errors` and `3 warnings`, and the button `Errors` shows 2

### Requirement: The filters stay while the page is open

The filters and the sort SHALL stay when a person selects another tab of the dock and selects `Problems` again, and when the list changes. A reload of the page SHALL give the values of the load.

#### Scenario: A reload

- **WHEN** `Errors` is not pressed, the text box holds `json`, the column `Message` is sorted, and a person reloads the page
- **THEN** each button is pressed, the text box is empty, and the header `Severity` shows the ascending sort

### Requirement: The filters with a keyboard and a screen reader

Each filter control SHALL have a name for a screen reader, and a person SHALL use it with the keyboard only. A toggle button SHALL show its state to a screen reader as pressed or not pressed.

#### Scenario: The keyboard only

- **WHEN** a person presses Tab until `Errors` has the focus and presses Space, and then presses Tab and types `json`
- **THEN** `Errors` is not pressed, and the table shows only the rows of the other severities that hold `json`

### Requirement: A hidden row leaves the selection

When a filter hides the selected row, the selection of the row and the line below the table SHALL leave.

#### Scenario: A filter hides the selected row

- **WHEN** a person selects an error row, and then presses `Errors`
- **THEN** no row is selected, and the line below the table leaves
