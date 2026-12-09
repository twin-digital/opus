# Spec Delta

## MODIFIED Requirements

### Requirement: A row goes to its thing

A click on a row, or Enter or Space on a row that has the focus, SHALL select the row and show its place on the page. The focus SHALL stay on the row. The selected row SHALL stay selected while the panel shows the same problem, and SHALL leave the selection when the problem leaves the list or the shown rows (a filter or the limit of rows).

#### Scenario: A row of an entity

- **WHEN** the panel has a row with the thing of the kind `entity` of the entity `Counter, Color`, and a person clicks the row
- **THEN** the select Model shows `Product`, the entity list has `Counter, Color` as the current item, and the inspector shows it

#### Scenario: The row leaves

- **WHEN** a row is selected, and its problem leaves the list
- **THEN** no row is selected, and the line below the table leaves

#### Scenario: A filter hides the selected row

- **WHEN** a person selects an error row, and then presses `Errors`
- **THEN** no row is selected, and the line below the table leaves

### Requirement: The rows with a keyboard

Tab SHALL move the focus to the sort buttons of the header, then to one row of the table: the row that had the focus last, else the selected row, else the first row. Up and Down SHALL move the focus one row, and Home and End to the first and the last row, with no selection. Tab SHALL then move the focus out of the table.

#### Scenario: The keyboard only

- **WHEN** a person presses Tab until a row has the focus, presses Down, and presses Enter
- **THEN** the second row is selected and its thing shows, and the next Tab moves the focus out of the table
