# Spec Delta

## ADDED Requirements

### Requirement: The entity list has the button Create entity

The entity list SHALL show the button `Create entity` in its header, after the count. With no entity, the zero state `No entities yet.` SHALL show the same button below its text. With no input port, the button SHALL be disabled and keep the focus. While its input waits, the button SHALL be busy.

#### Scenario: A product with no entity

- **WHEN** the model of the panel has no entity
- **THEN** the list shows the zero state with the text `No entities yet.` and the button `Create entity`

#### Scenario: The workbench does not run

- **WHEN** the page has no input port
- **THEN** the button `Create entity` is disabled, and a press sends no input

### Requirement: Create entity sends one add-entity input

A press of `Create entity` SHALL send one `<store>/add-entity` input with a new entity at the end of the list. The page SHALL make the ID: `e_` and a UUID in lowercase. The entity SHALL have no component. After the store accepts it, the panel SHALL select the new entity and move the focus to the select of the row `Add component`. With no component type, the focus SHALL go to the `Remove` of the new entity.

#### Scenario: A new entity in the sample product

- **WHEN** the panel shows the sample product, and the designer presses `Create entity`
- **THEN** the list shows a second item `No components` with a new short ID, the item is selected, the focus is on the select `Component type`, and the `state.json` of the product folder holds the new entity with no component

#### Scenario: A new entity with no component type

- **WHEN** the model of the panel has no component type, and the designer presses `Create entity`
- **THEN** the new entity is selected, and the focus is on the `Remove` of the new entity

#### Scenario: Two new entities

- **WHEN** the designer presses `Create entity` two times
- **THEN** the list shows two new items, and their IDs are different

### Requirement: The inspector has the row Add component

The inspector SHALL show the row `Add component` after the last group: the select `Component type` with one option for each component type of the model of the panel, in the order of the definitions, and the button `Add` with the accessible name `Add component`. The first option SHALL be selected. With no component type, the select SHALL show `No component types`, and the select and `Add` SHALL be disabled.

#### Scenario: The types of the sample product

- **WHEN** the inspector shows the sample entity
- **THEN** the select `Component type` has the options `Image`, `Counter`, `Sprite`, and `Color` in the order of the definitions

#### Scenario: A model with no component type

- **WHEN** the model of the panel has no component type, and an entity is selected
- **THEN** the select shows `No component types`, and the select and `Add` are disabled

### Requirement: Add sends one add-component input

A press of `Add` SHALL send one `<store>/add-component` input with the selected entity, at the end of its components, and a new component of the selected type with no field value. The page SHALL make the ID: `c_` and a UUID in lowercase. After the store accepts it, the inspector SHALL show the new group last, and the focus SHALL stay on `Add`.

#### Scenario: A second Counter

- **WHEN** the sample entity is selected, the designer selects `Counter` and presses `Add`
- **THEN** the inspector shows the groups `Counter`, `Color`, and `Counter` in this order, the last one with a new short ID and `no value` in its row `count`, and the list shows the name `Counter, Color, Counter`

### Requirement: The entity and each component have a button Remove

The inspector SHALL show the button `Remove` after the heading of the entity, with the accessible name `Remove <name> · <short ID>`, and the button `Remove` in the legend row of each group, with the accessible name `Remove <type label> · <short ID>`. With no input port, each button SHALL be disabled and keep the focus.

#### Scenario: The names of the buttons

- **WHEN** the inspector shows the sample entity
- **THEN** it has the buttons `Remove Counter, Color · e_99969ed3`, `Remove Counter · c_3b9f1d2e`, and `Remove Color · c_8e2a5c71`

### Requirement: A removal that loses nothing goes at once

When a removal loses no field value and breaks no reference in the model of the panel, a press of `Remove` SHALL send its input with no check. A component SHALL go by one `<store>/remove-component` input. An entity SHALL go by one `<store>/remove-entity` input with `clearReferences: true`.

#### Scenario: A new empty entity

- **WHEN** the designer selects an entity with no component that no value names, and presses `Remove`
- **THEN** the page sends one `product/remove-entity` input, and the list does not show the entity

### Requirement: A removal that loses data shows the check first

When a removal loses a field value, or a value of the model of the panel names the entity or the component (for an entity, also each of its components), a press of `Remove` SHALL show the removal check and send no input. `Remove` of the check SHALL send the input of "A removal that loses nothing goes at once". `Cancel` and Escape SHALL close the check and send no input.

#### Scenario: The sample entity

- **WHEN** the designer presses `Remove Counter, Color · e_99969ed3`
- **THEN** the inspector shows the check `Remove Counter, Color?` with the values that go `Counter · count` and `Color · color`, and no input goes

#### Scenario: Cancel

- **WHEN** the check is open, and the designer presses Escape
- **THEN** the check closes, no input goes, and the focus is on the button `Remove` that opened it

#### Scenario: A reference to the entity

- **WHEN** the `reference` field `target` of the entity `Pointer` names the entity `Room`, and the designer removes `Room` and presses `Remove` in the check
- **THEN** the check named `Pointer · <short ID> · target` in the references that are cleared, the page sent one `product/remove-entity` input with `clearReferences: true`, and the field `target` of `Pointer` has no value

### Requirement: The check names what a removal loses

The check SHALL have the title `Remove <name>?` and a list for each kind of loss that has an item: `Values that go` (each field with a value), `References that are cleared` (each `reference` or `reference-list` value that names the entity), and `References that stop being valid` (each `component` value that names a removed component). The check SHALL follow each change of the model while it is open.

#### Scenario: The form of the items

- **WHEN** the check of the entity `Room` lists the field `name` of its `Room` component and the field `target` of the entity `Pointer`
- **THEN** the items are `Room · name` and `Pointer · <short ID> · target`

#### Scenario: A component that a component field names

- **WHEN** the `component` field `follow` of the entity `Camera` names the `Sprite` component of `Hero`, and the designer presses the `Remove` of that component
- **THEN** the check `Remove Sprite?` shows `Camera · <short ID> · follow` in `References that stop being valid`, and after `Remove` the row `follow` shows the value as `(not valid)`

#### Scenario: The target goes while the check is open

- **WHEN** the check of an entity is open, and a hand edit removes that entity
- **THEN** the check closes, and the panel clears the selection

### Requirement: The focus after a removal

After the store accepts the removal of the selected entity, the panel SHALL clear the selection and move the focus to the entity list. After the store accepts the removal of a component, the focus SHALL go to the `Remove` of the next component, else of the previous component, else to the select `Component type`.

#### Scenario: The first of two components

- **WHEN** the designer removes the `Counter` component of the sample entity
- **THEN** the inspector shows only the group `Color`, and the focus is on `Remove Color · c_8e2a5c71`

### Requirement: A refused add or removal shows its reason

When the store refuses an input of `Create entity`, `Add`, or `Remove`, the panel SHALL show an alert with `The entity is not created.`, `The component is not added.`, `The entity is not removed.`, or `The component is not removed.` and the reason of `src/outcome-text.ts`. The alert SHALL be below the control or in the check. The focus SHALL stay on the control.

#### Scenario: A refused removal

- **WHEN** the check of the sample entity is open, the designer presses `Remove`, and the store refuses the input
- **THEN** the check shows the alert `The entity is not removed.` and the reason, and the list still shows the entity

### Requirement: The controls follow the model of the panel

With the select `Model` at `Workbench (tools)`, the controls SHALL send `store/<operation>` inputs, and the select `Component type` SHALL list the component types of the workbench model. While a product construct runs, an accepted input SHALL change the stage with no restart.

#### Scenario: A new Counter while the product runs

- **WHEN** the product runs, and the designer creates an entity, adds a `Counter` to it, and commits the count `5`
- **THEN** the stage shows a second count line, and the run does not restart

#### Scenario: The workbench model

- **WHEN** the select `Model` is at `Workbench (tools)`, and the designer presses `Create entity`
- **THEN** the page sends one `store/add-entity` input, and the `state.json` of the product does not change

### Requirement: A rewind is an undo of an add or a removal

Each add and each removal of the panel SHALL be one input of the record of the workbench construct. A rewind to the sequence number before that input SHALL restore the model of the panel and its `state.json`.

#### Scenario: Undo of a removal with a reference

- **WHEN** the designer removes the entity `Room` that the field `target` of `Pointer` names, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the list shows `Room` again at its earlier position, and the field `target` of `Pointer` names `Room`
