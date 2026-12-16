## MODIFIED Requirements

### Requirement: Definitions are data

A component type SHALL be declared as data with an `id`, a `label`, and a list of `fields`. Each field SHALL have an `id`, a `label`, and a `type`. The field types SHALL be `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, `component`, and `component-list`. A `bytes` field SHALL also have `accept`. A field of the type `asset`, `asset-list`, `component`, or `component-list` MAY have `requires`. A definition SHALL NOT need program code.

#### Scenario: A component type with one field

- **WHEN** a definition is `{ "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "label": "AppBar", "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }] }`
- **THEN** the model has a component type with the label `AppBar` and one string field with the label `title`

#### Scenario: A component type with each field type

- **WHEN** a component type has eleven fields with the types `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, `component`, and `component-list`
- **THEN** the model is correct, and each field has its type

#### Scenario: A field type that is not known

- **WHEN** a field has the type `date`
- **THEN** the model is not correct, and the problem names the component type, the field, and the eleven field types

### Requirement: The keys accept and requires belong to their field types

Only a `bytes` field SHALL have `accept`, and only a field of the type `asset`, `asset-list`, `component`, or `component-list` SHALL have `requires`. For an `asset` field and an `asset-list` field, `requires` SHALL be the ID of a component type. For a `component` field and a `component-list` field, it SHALL be a list of requirement items. A different field with one of these keys SHALL make the model incorrect. The validated model SHALL hold `accept` and `requires` for their fields.

#### Scenario: A string field with accept

- **WHEN** a `string` field has `accept: ["image/*"]`
- **THEN** the model is not correct, and the problem names the field, `accept`, and the type `bytes`

#### Scenario: A reference field with requires

- **WHEN** a `reference` field has `requires`
- **THEN** the model is not correct, and the problem names the field, `requires`, and the types `asset`, `asset-list`, `component`, and `component-list`

#### Scenario: An asset field with a list

- **WHEN** an `asset` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: The validated model holds a requirement

- **WHEN** a `component` field has `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the model is correct
- **THEN** the field of the validated model holds the same `requires`

#### Scenario: An asset-list field with a list

- **WHEN** an `asset-list` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: A component-list field with a list

- **WHEN** a `component-list` field has `requires: [{ "name": "output", "type": "image-list" }]`, and the model is correct
- **THEN** the field of the validated model holds the same `requires`

## ADDED Requirements

### Requirement: A value of a component-list field is a list of component IDs

A value of a `component-list` field SHALL be a list of strings, each with the prefix `c_` and a UUID in lowercase. The list SHALL keep its order, and MAY be empty. A value that is not a list, an item of a different form, and one ID two times in a list SHALL make the model incorrect. A `component-list` field SHALL be able to be a field of a component of an entity or of an asset. An item MAY name a component of an entity or of an asset.

#### Scenario: A list of two components

- **WHEN** a `component-list` field holds the IDs of two components of entities of the model
- **THEN** the model is correct, and the validated value holds the two IDs in the same order

#### Scenario: One ID two times

- **WHEN** a `component-list` field holds the same ID two times
- **THEN** the model is not correct, and the problem names the field and the ID

#### Scenario: A value that is not a list

- **WHEN** a `component-list` field holds the ID of one component as a string
- **THEN** the model is not correct, and the problem names the field and the type `component-list`

### Requirement: An item of a component-list that is not valid is a warning

The `requires` of a `component-list` field SHALL obey the rules of the `requires` of a `component` field. An item whose target is not in the model or in the models of `targets`, and an item whose target does not meet the requirement, SHALL be a warning of the validation, and SHALL NOT make the model incorrect. The warning SHALL name the field, the place of the item, and the reason. The check of a cycle of component references SHALL NOT follow a `component-list` value.

#### Scenario: An item with no target

- **WHEN** the second item of a `component-list` value names no component
- **THEN** the model is correct, and the validation gives one warning that names the field and the item 1

#### Scenario: An item that does not meet the requirement

- **WHEN** a `component-list` field requires the field `output` of the type `image-list`, and an item names a component with no such field
- **THEN** the model is correct, and the validation gives one warning that names the field `output`

### Requirement: The store accepts and keeps a component-list value

The store SHALL accept a correct `component-list` value in each input that sets a field, and SHALL refuse a value that makes the model incorrect. A removal of a component SHALL NOT depend on a `component-list` value that names it, and SHALL NOT change that value.

#### Scenario: A removed component

- **WHEN** a `component-list` value names the component `C`, and an input removes `C`
- **THEN** the input applies, and the value still holds the ID of `C`

#### Scenario: A duplicate in a write

- **WHEN** an input sets a `component-list` field to a list with one ID two times
- **THEN** the store refuses the input
