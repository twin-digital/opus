## ADDED Requirements

### Requirement: A list of components has a read-only list

A row of a `component-list` field SHALL show one line for each item of the value, in order, with the text that the select of a `component` field shows for that component. An item with no target SHALL show `Not found` in `fg-muted`. With no item, the row SHALL show `No components.` The row SHALL have no control that changes the value and no button `Clear`. It SHALL show its first 8 items and the button `Show all <count>`. With all items open, the button SHALL be `Show the first 8`. In the run mode, the row shows the text `Saved value` with no button `Keep live value`.

#### Scenario: Three items

- **WHEN** the selected entity has a `component-list` field that names two components of the model and one ID with no component
- **THEN** the row shows three lines, in the order of the value, and the third is `Not found`

#### Scenario: Twelve items

- **WHEN** the value holds twelve items
- **THEN** the row shows eight lines and `Show all 12`

#### Scenario: A live value in the run mode

- **WHEN** the run mode is on, and the live value of a `component-list` field is different from the saved value
- **THEN** the row shows `Saved value: <n> items` and no button `Keep live value`

#### Scenario: No control

- **WHEN** the designer moves through the inspector with the Tab key
- **THEN** the row of the `component-list` field takes no focus but for `Show all <count>`
