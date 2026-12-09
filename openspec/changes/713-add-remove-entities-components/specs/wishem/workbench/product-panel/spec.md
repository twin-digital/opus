## ADDED Requirements

### Requirement: The list creates an entity

The entity list SHALL have the button `Create entity` at the end of its header. With no entity, the list SHALL show the text `No entities yet.` and the button `Create entity` below it. A press SHALL send one `<store>/add-entity` input with a new entity that has no component and an ID `e_<UUID>` that the page makes, and no `index`.

#### Scenario: A new project

- **WHEN** the product has no entity and the designer presses `Create entity`
- **THEN** the page sends one `product/add-entity` input whose entity has an ID that matches `^e_[0-9a-f-]{36}$` and `components` `[]`, and the list shows one item `No components`

#### Scenario: The keyboard

- **WHEN** the focus is on the select `Model` and the designer presses Tab
- **THEN** the focus is on `Create entity`, and Enter or Space presses it

### Requirement: The new entity is selected

When the outcome of `add-entity` is `ok` and the model of the panel holds the new entity, the panel SHALL select it and SHALL move the focus to the select `Component type` of the inspector. The outcome and the change of the part can arrive in either order. After a refusal, the selection SHALL NOT change.

#### Scenario: The outcome first

- **WHEN** the outcome `ok` arrives before the part `product` holds the new entity
- **THEN** the panel selects the new entity when the part holds it, and the focus is on the select `Component type`

#### Scenario: The part first

- **WHEN** the part `product` holds the new entity before the outcome `ok` arrives
- **THEN** the panel selects the new entity after the outcome, and the selection is not cleared in between

### Requirement: The inspector adds a component

The inspector of an entity SHALL end with the row `Add component`: the select `Component type` with the placeholder `Select a type`, and the button `Add component`. The button SHALL be disabled while the select has no value. A press SHALL send one `<store>/add-component` input with the entity, a new component of the selected type with an ID `c_<UUID>` that the page makes and no field value, and no `index`. The select SHALL keep its value, and the focus SHALL stay on the button.

#### Scenario: Add a Counter

- **WHEN** the designer selects `Counter` in `Component type` and presses `Add component`
- **THEN** the page sends one `product/add-component` input whose component has an ID that matches `^c_[0-9a-f-]{36}$`, the type of `Counter`, and `fields` `{}`, and the inspector shows the last group `Counter` with `no value` in `count`

#### Scenario: A second component of one type

- **WHEN** the entity has a `Color` component and the designer adds `Color` again
- **THEN** the store adds a second `Color` component, and the inspector shows two groups `Color`

### Requirement: The options of the select Component type

The select `Component type` SHALL have one option for each component type of the model of the panel, in the order of the definitions, with the label of the type. Two types with the same label SHALL show the label and the short ID of the type. With no component type in the model, the select and the button `Add component` SHALL be disabled, and the row SHALL show `The model has no component types.`.

#### Scenario: No component type

- **WHEN** the model of the panel has no component type
- **THEN** the select `Component type` and the button `Add component` are disabled, and the row shows `The model has no component types.`

### Requirement: The inspector removes an entity and a component

The inspector SHALL show the button `Remove entity` at the end of the heading line, with the accessible name `Remove the entity <name> <short ID>`, and the button `Remove` at the end of the legend line of each group, with the accessible name `Remove the component <type label> <short ID>`. A press SHALL send one `<store>/remove-entity` or `<store>/remove-component` input at once when the removal has no impact, and SHALL show the check first when it has an impact.

#### Scenario: A component with no value

- **WHEN** the designer presses `Remove` of a component that has no field value and that no `component` value names
- **THEN** the page sends one `product/remove-component` input with that component, and shows no check

#### Scenario: A component with a value

- **WHEN** the designer presses `Remove` of a component that has one field value
- **THEN** the page shows the check, and sends no input

### Requirement: The impact of a removal

The impact of a removal SHALL be each field value that the removal drops, each `reference` value or `reference-list` item of a different owner of the model that names the removed entity, and each `component` value in the part `product` or the part `store` that names a removed component and that the removal keeps. A value in a component that the removal removes SHALL NOT name the thing as a reference.

#### Scenario: A reference of the entity to itself

- **WHEN** a `reference` field of the entity names the entity itself, and the designer presses `Remove entity`
- **THEN** the check counts the value in `It loses <n> values.`, and shows no field that names the entity

### Requirement: The check before a removal

The check SHALL show the question `Remove the entity <name> · <short ID>?` or `Remove the component <type label> · <short ID>?`, then `It loses 1 value.` or `It loses <n> values.` when the removal drops values. With no field that blocks the removal, it SHALL show `Cancel` and the danger button `Remove`, and `Remove` SHALL send the input of the removal. One check SHALL show at a time.

#### Scenario: Two values

- **WHEN** the designer presses `Remove entity` of `Counter, Color`, which has two values
- **THEN** the check shows `Remove the entity Counter, Color · <short ID>?`, `It loses 2 values.`, `Cancel`, and `Remove`

### Requirement: The check lists the fields that a removal breaks

For each `component` value that the removal leaves not valid, the check SHALL show the line `<field label> of <owner text>` below the text `These fields name a component that the removal removes. They show as not valid after it:`. The owner text SHALL be the name of the entity or `asset <short ID>`, then ` · <short ID>`, then ` (Workbench)` or ` (Product)` when the field is in the other model.

#### Scenario: A workbench value names the component

- **WHEN** the model is `Product`, the field `target` of a workbench component names a product component, and the designer presses `Remove` of that product component
- **THEN** the check shows the line `target of <owner name> · <short ID> (Workbench)`, and `Remove` sends one `product/remove-component` input

### Requirement: The check lists the fields that block a removal

For each `reference` value or `reference-list` item that names the entity, the check SHALL show one line below the text `These fields name the entity. Clear each one first:`, with the text `<field label> of <owner text>`. When the owner is an entity, the line SHALL be a button with the accessible name `Select <owner text>`, and a press SHALL close the check and select the entity. When the owner is an asset, the line SHALL be text. Then the check SHALL show `Cancel` and no `Remove`.

#### Scenario: A field names the entity

- **WHEN** the field `to` of a `Link` component of a different entity names the entity, and the designer presses `Remove entity`
- **THEN** the check shows `These fields name the entity. Clear each one first:`, the button `to of Link · <short ID>`, and `Cancel`, and no `Remove`

#### Scenario: Select the owner

- **WHEN** the designer presses the button `to of Link · <short ID>`
- **THEN** the check closes, and the entity `Link` is selected

#### Scenario: An asset names the entity

- **WHEN** a `reference` field of a component of an asset names the entity, and the designer presses `Remove entity`
- **THEN** the check shows the line `<field label> of <asset text>` with no button, `Cancel`, and no `Remove`

### Requirement: The focus of the check

When the check opens, the focus SHALL go to `Cancel`. `Cancel` and Escape SHALL close the check, send nothing, and put the focus on the remove button that opened it.

#### Scenario: Escape

- **WHEN** the check of a component is open and the designer presses Escape
- **THEN** the check closes, no input is sent, and the focus is on the button `Remove` of that component

### Requirement: The focus after a removal

After the removal of the selected entity, the focus SHALL go to the list. After the removal of a component, the focus SHALL go to the button `Remove` of the group that is now at the same place, else of the last group, else to the select `Component type`.

#### Scenario: The last component

- **WHEN** the entity has one component and the designer removes it
- **THEN** the inspector shows no group, and the focus is on the select `Component type`

#### Scenario: The first of two components

- **WHEN** the entity has the components `Counter` and `Color`, and the designer removes `Counter`
- **THEN** the focus is on the button `Remove` of `Color`

### Requirement: A structure control shows the state of its input

While the input of `Create entity`, `Add component`, a remove button, or `Remove` of the check waits, that button SHALL show its loading state and SHALL stay in the focus order, and a second press SHALL send nothing. After a refusal, an alert line in `danger-text` SHALL show `The entity is not created.`, `The component is not added.`, `The entity is not removed.`, or `The component is not removed.`, and the reason: below the button, or in the check. The next press SHALL clear the line.

#### Scenario: A refused removal

- **WHEN** a different client adds a reference to the entity after the check opens, and the designer presses `Remove`
- **THEN** the check stays open and shows the alert `The entity is not removed.` with the problem of the store

### Requirement: The structure controls with no input port

With no input port, `Create entity`, the select `Component type`, `Add component`, `Remove entity`, and each `Remove` SHALL be disabled.

#### Scenario: No input port

- **WHEN** the page has no input port
- **THEN** `Create entity`, the select `Component type`, `Add component`, `Remove entity`, and each `Remove` are disabled

### Requirement: The structure controls with each model

With the model `Workbench`, each structure control SHALL send `store/<operation>`, and the select `Component type` SHALL offer the component types of the workbench model. With the model `Product`, each structure control SHALL send `product/<operation>`.

#### Scenario: The workbench model

- **WHEN** the model is `Workbench` and the designer presses `Create entity`
- **THEN** the page sends one `store/add-entity` input, and the part `product` does not change

### Requirement: The structure controls while the product runs

While the product runs, the structure controls SHALL stay enabled and SHALL send the same inputs, and the running construct SHALL get the change.

#### Scenario: Add a component while the product runs

- **WHEN** `play` runs, the designer adds a `Counter` component to a new entity, and sets `count` to `5`
- **THEN** the stage shows a second line `Count <n>` that starts at `5` or more and grows

### Requirement: A rewind of the workbench is an undo of a structure change

Each add and each removal SHALL be one input, so a rewind of the workbench to the sequence number before it SHALL undo it.

#### Scenario: A rewind

- **WHEN** the designer creates an entity and adds a component, and a client sends `hub/rewind` to the sequence number before the creation
- **THEN** the list shows the entities of before, and `state.json` holds no new entity
