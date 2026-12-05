## MODIFIED Requirements

### Requirement: Definitions are data

A component type SHALL be declared as data with an `id`, a `label`, and a list of `fields`. Each field SHALL have an `id`, a `label`, and a `type`. The field types SHALL be `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, and `component`. A `bytes` field SHALL also have `accept`, and an `asset` field, an `asset-list` field, and a `component` field MAY also have `requires`. A definition SHALL NOT need program code.

#### Scenario: A component type with one field

- **WHEN** a definition is `{ "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "label": "AppBar", "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }] }`
- **THEN** the model has a component type with the label `AppBar` and one string field with the label `title`

#### Scenario: A component type with each field type

- **WHEN** a component type has nine fields with the types `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, and `component`
- **THEN** the model is correct, and each field has its type

#### Scenario: A field type that is not known

- **WHEN** a field has the type `date`
- **THEN** the model is not correct, and the problem names the component type, the field, and the nine field types

### Requirement: The keys accept and requires belong to their field types

Only a `bytes` field SHALL have `accept`, and only an `asset` field, an `asset-list` field, or a `component` field SHALL have `requires`. The `requires` of an `asset` field and of an `asset-list` field SHALL be the ID of a component type, and the `requires` of a `component` field SHALL be a list of requirement items. A different field with one of these keys SHALL make the model incorrect. The validated model SHALL hold `accept` and `requires` for their fields.

#### Scenario: A string field with accept

- **WHEN** a `string` field has `accept: ["image/*"]`
- **THEN** the model is not correct, and the problem names the field, `accept`, and the type `bytes`

#### Scenario: A reference field with requires

- **WHEN** a `reference` field has `requires`
- **THEN** the model is not correct, and the problem names the field, `requires`, and the types `asset`, `asset-list`, and `component`

#### Scenario: An asset field with a list

- **WHEN** an `asset` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: The validated model holds a requirement

- **WHEN** a `component` field has `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the model is correct
- **THEN** the field of the validated model holds the same `requires`

#### Scenario: An asset-list field with a list

- **WHEN** an `asset-list` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

## ADDED Requirements

### Requirement: A value of an asset-list field is a list of asset IDs

A value of an `asset-list` field SHALL be a JSON list. Each item SHALL be the ID of an asset of the same model, by the rules of an `asset` value. No ID SHALL be in one list two times. An empty list SHALL be a correct value, and it SHALL be different from an omitted field. The order of the items SHALL be part of the value. The field SHALL be able to be a field of a component of an entity or of an asset.

#### Scenario: A list of two assets

- **WHEN** an `asset-list` field of the entity `generator` holds the IDs of the assets `first` and `second`
- **THEN** the model is correct, and the value holds the two IDs in that order

#### Scenario: An empty list

- **WHEN** an `asset-list` field holds `[]`
- **THEN** the model is correct, and the component holds the field with the value `[]`

#### Scenario: A value that is not a list

- **WHEN** an `asset-list` field holds the ID of one asset as a string
- **THEN** the model is not correct, and the problem names the entity, the field, and the type `asset-list`

#### Scenario: An item that is not an asset ID

- **WHEN** an `asset-list` field holds the ID of an entity at the index `0`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and the prefix `a_`

#### Scenario: An item that is not a string

- **WHEN** an `asset-list` field holds the number `7` at the index `1`
- **THEN** the model is not correct, and the problem names the entity, the field, and the index `1`

#### Scenario: An item that names no asset

- **WHEN** an `asset-list` field holds `a_00000000-0000-4000-8000-000000000000` at the index `1`, and no asset of the model has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, the ID, and the index `1`

#### Scenario: An ID two times

- **WHEN** an `asset-list` field holds the ID of `first` at the index `0` and at the index `2`
- **THEN** the model is not correct, and the problem names the entity, the field, the ID of `first`, and the index `2`

#### Scenario: A list in an asset that names itself

- **WHEN** an `asset-list` field of a component of the asset `sheet` holds the ID of `sheet`
- **THEN** the model is correct

### Requirement: An asset-list field can require a component type

The definition of an `asset-list` field MAY have `requires`, the ID of a component type of the model. When it has `requires`, each asset that an item names SHALL have a component of that type. The flag `enabled` of that component and of the asset SHALL NOT change this rule.

#### Scenario: Two images

- **WHEN** an `asset-list` field requires the component type `Image`, and each of its two items names an asset with an `Image` component
- **THEN** the model is correct

#### Scenario: One item with no image

- **WHEN** an `asset-list` field requires the component type `Image`, and its item at the index `1` names an asset with no `Image` component
- **THEN** the model is not correct, and the problem names the entity, the field, the index `1`, the asset, and the label `Image`

#### Scenario: A component type that is not defined

- **WHEN** an `asset-list` field has `requires` with an ID that is not the ID of a component type of the model
- **THEN** the model is not correct, and the problem names the field and `requires`

### Requirement: The time of the validation grows with the size of the model

The validation SHALL find the field definition of each value and the asset of each use in a time that does not grow with the number of fields of the type or with the number of assets. When two fields of a component type have one ID, or two assets have one ID, the validation SHALL use the first one, and the messages SHALL be the same as before.

#### Scenario: Many fields and many values

- **WHEN** a test calls `validateModel` for a model whose component type has 2000 fields and whose components hold 2000 values, with a spy that counts the items of each search (`find`, `some`, `filter`, `includes`, and the others) of an array with 100 items or more
- **THEN** the count is less than 5 times 2000, and a search of the 2000 fields for each value counts 2000 times 2000

#### Scenario: Many assets and many uses

- **WHEN** a test calls `validateModel` for a model with 2000 assets and 2000 uses that name them (one test with `asset` values, and one with `asset-list` items), with the same spy
- **THEN** the count is less than 5 times 2000, and a search of the 2000 assets for each use counts 2000 times 2000
