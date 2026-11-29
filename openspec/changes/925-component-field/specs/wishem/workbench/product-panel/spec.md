# Spec Delta

## MODIFIED Requirements

### Requirement: The page shows the product panel when a product is mounted

When the joined state of the link has the part `product`, the page SHALL show the product panel in the space below the pictures of the views. When the joined state has no part `product`, the page SHALL NOT show the product panel. The product panel SHALL read the parts `product` and `store` only, and SHALL NOT read the part `constructs`. It SHALL read the part `store` only for the model `Workbench` of the select `Model` and for the options of a `component` field of the workbench.

#### Scenario: A workbench with the sample product

- **WHEN** the workbench runs with the sample product mounted, and a web browser opens the page
- **THEN** the page shows the app bar, and below it the product panel with the select `Model` at `Product` and one entity in the list

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product, and a web browser opens the page
- **THEN** the page shows the app bar and the zero state, and no product panel

## ADDED Requirements

### Requirement: The select Model selects the model of the panel

The product panel SHALL show the select `Model` above the entity list, with the options `Product` and `Workbench`. The first value SHALL be `Product`. With `Product`, the list and the inspector SHALL show the part `product`. With `Workbench`, they SHALL show the part `store`. A change of the select SHALL clear the selection of the entity.

#### Scenario: The workbench model

- **WHEN** the designer selects `Workbench` in the select `Model`
- **THEN** the list shows each entity of the part `store`, and the inspector shows the zero state

#### Scenario: Back to the product

- **WHEN** an entity of the workbench is selected, and the designer selects `Product`
- **THEN** the list shows the entities of the part `product`, and no entity is selected

### Requirement: A change of the workbench model goes to the store store

With the model `Workbench`, each change of the panel SHALL send the input of the same operation to the store `store`: `store/set-field`, `store/clear-field`, `store/add-reference`, `store/remove-reference`, `store/set-entity-enabled`, or `store/set-component-enabled`. The hub SHALL record the input with the source of the input subsystem of the page, and a rewind of the workbench construct to the sequence number before it SHALL restore the value.

#### Scenario: A commit in the workbench model

- **WHEN** the model is `Workbench`, and the designer commits a new value in a row
- **THEN** the page sends one `store/set-field` input, and no `product/set-field` input

#### Scenario: An undo of a change of the workbench model

- **WHEN** the designer changes a `component` field of the workbench from `C1` to `C2`, and the workbench construct rewinds to the sequence number before that input
- **THEN** the row shows `C1` again, and the `state.json` of the workbench model folder holds `C1`

### Requirement: A component field has a select of the components that meet its requirement

A `component` field SHALL have a select with one option for each component that meets the requirement of the field: of the part `product` for a field of the product, and of the parts `store` and `product` for a field of the workbench, in two groups `Workbench` and `Product`. An option SHALL give the label of the component type, the short ID of the component, and its owner. A group with no option SHALL NOT show. A change of the select SHALL commit.

#### Scenario: Only the components that meet the requirement

- **WHEN** a field of the workbench requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the product has a `Sprite` component of an asset with an image field and a `Caption` component with a string field `image`
- **THEN** the group `Product` of the select holds the option `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`, and no option of `Caption`, `Counter`, or `Color`

#### Scenario: The row of a component field

- **WHEN** the selected entity has a `component` field
- **THEN** the row of the field shows a select, and the mono label `COMPONENT`

#### Scenario: An owner that is an entity

- **WHEN** a component that meets the requirement is the `Caption` component of the sample entity
- **THEN** its option is `Caption · c_1a2b3c4d in Counter, Color · e_99969ed3`

#### Scenario: A field with no value

- **WHEN** the `component` field has no value
- **THEN** the select shows the option `No value`, and the row shows `no value`

### Requirement: A reference that is not valid shows in an error state

When the value of a `component` field is a reference that is not valid, the row SHALL keep the value, SHALL show it as the selected option with the text `(not valid)`, SHALL mark the select as invalid, and SHALL show a line with the reason below the control. The row SHALL leave the error state when the reference is valid again: after a selection of a different component, after a clear, or after a change of the target that meets the requirement.

#### Scenario: A rename of the field of the target

- **WHEN** a person renames the field `image` of the type `Sprite` of the product to `picture`
- **THEN** the row of the workbench field shows the line `The reference is not valid: Sprite · c_9d8c7b6a has no field "image" of the type "bytes" that accepts "image/*". Select a different component.`, and the select has `aria-invalid="true"`

#### Scenario: The rename back

- **WHEN** the person renames the field `picture` back to `image`
- **THEN** the row shows no error line, and the select has no `aria-invalid`

#### Scenario: The removal of the target

- **WHEN** a person removes the asset that holds the target
- **THEN** the row shows the line `The reference is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component.`, and the value of the field does not change

#### Scenario: A repair by a selection

- **WHEN** the row is in the error state, and the designer selects an option of the select
- **THEN** the page sends one `set-field` input with the ID of that component, and after its acceptance the row shows no error line
