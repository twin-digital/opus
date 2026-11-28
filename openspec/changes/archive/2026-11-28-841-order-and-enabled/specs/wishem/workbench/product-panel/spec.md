## MODIFIED Requirements

### Requirement: The list shows each entity of the product

The product panel SHALL show one item for each entity of the part `product`, in the order of the entities. Each item SHALL show the name of the entity and the short form of its ID. The name SHALL be the labels of the component types of its components, in the order of the components, with a comma and a space between them. An entity with no component SHALL have the name `No components`. The short form SHALL be the first 10 characters of the ID.

#### Scenario: The sample entity

- **WHEN** the product panel shows the sample product
- **THEN** the list has one item with the name `Counter, Color` and the short ID `e_99969ed3`

#### Scenario: A product with no entity

- **WHEN** the part `product` has no entity
- **THEN** the list shows the zero state with the text `No entities yet.`

### Requirement: The inspector shows the selected entity

When no entity is selected, the inspector SHALL show the zero state with the text `Select an entity to change it.`. When an entity is selected, the inspector SHALL show its name and its full ID, and one group for each of its components, in the order of the components. Each group SHALL show the label of the component type and one row for each field of the component type, in the order of the fields, also for a field with no value.

#### Scenario: The sample entity is selected

- **WHEN** the designer selects the item `Counter, Color`
- **THEN** the inspector shows the group `Counter` with the row `count` and the value `0`, and then the group `Color` with the row `color` and the value `#1d4ed8`

#### Scenario: A field with no value

- **WHEN** the component of the selected entity has no value for a field of its component type
- **THEN** the row of that field shows an empty control and the text `no value`

### Requirement: A commit sends one set-field input to the product

A commit in a row SHALL send one `product/set-field` input through the input port of the page, with the ID of the component, the field, and the new value. In a text field, Enter or a move of the focus out of the field SHALL commit. In a check box and in a select, a change SHALL commit. A commit of a value that is equal to the current value SHALL send no input. The hub SHALL record the input with the source of the input subsystem of the page.

#### Scenario: A new count

- **WHEN** the designer selects the sample entity, types `7` in the row `count`, and presses Enter
- **THEN** the hub applies one `product/set-field` input with the value `7` as a number, its source is `page-<hex>-input`, and the `state.json` of the product folder holds the count `7`

#### Scenario: A new color while a product construct runs

- **WHEN** a product construct `play` runs, and the designer commits `#b91c1c` in the row `color`
- **THEN** the `state.json` of the product folder holds `#b91c1c`, and the part `store` of `play` holds `#b91c1c`

#### Scenario: The same value

- **WHEN** the designer moves the focus out of the row `count` with no change of its text
- **THEN** the page sends no input

#### Scenario: The second of two components of one type

- **WHEN** the selected entity has two `Color` components, and the designer commits `#15803d` in the row `color` of the second group
- **THEN** the hub applies one `product/set-field` input with the ID of the second component, and the first group still shows its color

### Requirement: A row clears the value of its field

Each row SHALL show a button with the label `Clear` and the accessible name `Clear <label of the field>`, for each of the four field types. A press SHALL send one `product/clear-field` input through the input port of the page, with the ID of the component and the field. The hub SHALL record the input with the source of the input subsystem of the page. After an accepted clear, the row SHALL show an empty control and the text `no value`.

#### Scenario: The count is cleared

- **WHEN** the designer selects the sample entity and presses the button `Clear count`
- **THEN** the hub applies one `product/clear-field` input for the field `count`, its source is `page-<hex>-input`, the row `count` shows an empty text field and `no value`, and the `state.json` of the product folder holds no value for `count`

#### Scenario: A reference is cleared

- **WHEN** the selected entity has a `reference` field that names a different entity, and the designer presses its button `Clear`
- **THEN** the select of the row shows `No value`, and the hub then accepts `product/remove-entity` for the entity that the field named

#### Scenario: A boolean is cleared

- **WHEN** a `boolean` field holds `false`, and the designer presses its button `Clear`
- **THEN** the check box is not checked, and the row shows `no value`

#### Scenario: A clear while a product construct runs

- **WHEN** a product construct `play` of the sample product is paused with a count of `25`, and the designer clears the row `color`
- **THEN** the part `store` of `play` holds no value for `color`, and it still holds the count `25`

### Requirement: A change of a list sends one list input to the product

The button `Add` SHALL send one `product/add-reference` input with the ID of the component, the field, and the ID of the selected option. The button `Remove` of an item SHALL send one `product/remove-reference` input with the ID of that item. The row SHALL show the state of the change by the requirement "A row shows the state of its change". The hub SHALL record the input with the source of the input subsystem of the page.

#### Scenario: A third card

- **WHEN** the designer selects `wolf` in the select of the row `cards` and activates `Add`
- **THEN** the hub applies one `product/add-reference` input with the ID of `wolf`, its source is `page-<hex>-input`, the row shows three items with `wolf` last, and the `state.json` of the product folder holds the three IDs in that order

#### Scenario: A card is removed

- **WHEN** the designer activates `Remove` of the item `owl`
- **THEN** the hub applies one `product/remove-reference` input with the ID of `owl`, and the row shows the other items in their order

#### Scenario: A hand edit of the order

- **WHEN** the row shows `goat` and then `owl`, and a hand edit of the `state.json` of the product folder reverses the list
- **THEN** the row shows `owl` and then `goat`, and the person does not reload the page

#### Scenario: A removal of an entity in a list

- **WHEN** a client of the link sends `product/remove-entity` for `goat`, and the list of `deck` holds `goat`
- **THEN** the hub refuses the input, and the row still shows `goat`

#### Scenario: Undo of a removal from the list

- **WHEN** the designer removes `owl` from the list, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the row shows `owl` again, and the `state.json` of the product folder holds the ID of `owl`

## ADDED Requirements

### Requirement: A check box sets the flag enabled

The check box `Enabled` of the entity SHALL show the flag `enabled` of the entity, and a change SHALL send one `product/set-entity-enabled` input with the ID of the entity and the new value. The check box `Enabled` of a component SHALL show the flag of the component, and a change SHALL send one `product/set-component-enabled` input with the ID of the component and the new value. The hub SHALL record the input with the source of the input subsystem of the page.

#### Scenario: A component is disabled

- **WHEN** the designer selects the sample entity and clears the check box `Enabled` of the `Color` group
- **THEN** the hub applies one `product/set-component-enabled` input with the ID of the `Color` component and `false`, its source is `page-<hex>-input`, the check box is not checked, and the `state.json` of the product folder holds `"enabled": false` for that component

#### Scenario: An entity is disabled

- **WHEN** the designer clears the check box `Enabled` of the sample entity
- **THEN** the hub applies one `product/set-entity-enabled` input with `false`, the list item shows the badge `Disabled`, and the check boxes of the components keep their values

#### Scenario: A disabled component while a product construct runs

- **WHEN** a product construct `play` of the sample product runs with its views on the stage, and the designer clears the check box `Enabled` of the `Color` group
- **THEN** the stage draws no picture of the `Color` component, and the part `store` of `play` holds `enabled: false` for that component

#### Scenario: A hand edit of the flag

- **WHEN** the panel shows the sample entity, and a hand edit of the `state.json` of the product folder sets `enabled` of the `Counter` component to `false`
- **THEN** the check box `Enabled` of the `Counter` group is not checked, and the person does not reload the page

### Requirement: The names of a check box Enabled

The check box `Enabled` of the entity SHALL have the accessible name `Entity enabled`. The check box of a component SHALL have the accessible name `<label of the component type> <short ID of the component> enabled`.

#### Scenario: The names

- **WHEN** the designer selects the sample entity
- **THEN** the inspector has a check box with the name `Entity enabled`, and check boxes with the names `Counter <short ID> enabled` and `Color <short ID> enabled`

### Requirement: A rewind of the workbench is an undo of a change of a flag

A change of a flag that the product panel sends SHALL be an input of the record of the workbench construct. A rewind of the workbench construct to the sequence number before that input SHALL restore the flag in the panel and in the `state.json` of the product folder.

#### Scenario: Undo of a disabled component

- **WHEN** the designer clears the check box `Enabled` of the `Color` group, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the check box `Enabled` of the `Color` group is checked, and the `state.json` of the product folder holds `"enabled": true` for that component

### Requirement: The list marks a disabled entity

The list SHALL show one label for each component in the name, also for two components of one type. An entity with `enabled: false` SHALL show the badge `Disabled` after its name.

#### Scenario: Two components of one type

- **WHEN** the sample entity has the components `Counter`, `Color`, and a second `Color`, in this order
- **THEN** its item has the name `Counter, Color, Color`

#### Scenario: A disabled entity

- **WHEN** the sample entity has `enabled: false`
- **THEN** its item shows the name `Counter, Color` and the badge `Disabled`

### Requirement: A check box Enabled shows the state of its change

While a change waits for its outcome, the check box SHALL be disabled and SHALL have `aria-busy="true"`. After a rejection, the check box SHALL show the flag of the part `product`, and a line below it SHALL show `The change is not saved.` and the reason, in an element with the role `alert`. With no input port, the check box SHALL be disabled.

#### Scenario: The workbench does not run

- **WHEN** the process of the workbench stopped, and the designer clears the check box `Enabled` of the `Color` group
- **THEN** the check box is checked again, and the line shows `The change is not saved. The workbench does not run. Start it, and try again.`

### Requirement: The inspector shows the ID and the flag of each component

The inspector SHALL show the check box `Enabled` of the selected entity. Each group SHALL show the short form of the ID of its component, the first 10 characters, and the check box `Enabled` of the component.

#### Scenario: Two components of one type

- **WHEN** the selected entity has two `Color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the inspector shows two groups `Color`, each with the short ID of its own component, the first with `#1d4ed8` and the second with `#b91c1c`
