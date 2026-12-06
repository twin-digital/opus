# Spec Delta

## MODIFIED Requirements

### Requirement: Definitions are data

A component type SHALL be declared as data with an `id`, a `label`, and a list of `fields`. Each field SHALL have an `id`, a `label`, and a `type`. The field types SHALL be `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, and `component`. A `bytes` field SHALL also have `accept`, and an `asset` field, an `asset-list` field, and a `component` field MAY also have `requires`. A definition SHALL NOT need program code.

#### Scenario: A component type with one field

- **WHEN** a definition is `{ "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "label": "AppBar", "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }] }`
- **THEN** the model has a component type with the label `AppBar` and one string field with the label `title`

#### Scenario: A component type with each field type

- **WHEN** a component type has ten fields with the types `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, and `component`
- **THEN** the model is correct, and each field has its type

#### Scenario: A field type that is not known

- **WHEN** a field has the type `date`
- **THEN** the model is not correct, and the problem names the component type, the field, and the ten field types

### Requirement: A component field can require fields of its target

The `requires` of a `component` field SHALL be a list. Each item SHALL be an object with a `name` and a `type`. The `name` SHALL be a prop name: a letter, then letters and digits. No `name` SHALL be in one list two times. The `type` SHALL be a field type. An empty list SHALL be correct. A list that does not obey these rules SHALL make the model incorrect.

#### Scenario: A requirement of an image

- **WHEN** a `component` field has `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`
- **THEN** the model is correct

#### Scenario: A requirement that is not a list

- **WHEN** a `component` field has `requires: "image"`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: A name that is not a prop name

- **WHEN** an item of `requires` has the name `the image` or `2d`
- **THEN** the model is not correct, and the problem names the field, the index of the item, and the name

#### Scenario: A name two times

- **WHEN** two items of `requires` have the name `image`
- **THEN** the model is not correct, and the problem names the field and the name `image`

#### Scenario: A type that is not known

- **WHEN** an item of `requires` has the type `date`
- **THEN** the model is not correct, and the problem names the field, the index of the item, and each member of `FIELD_TYPES`

## ADDED Requirements

### Requirement: A value of an image-list field is a list of image items

A value of an `image-list` field SHALL be a JSON list. Each item SHALL be an object with the key `image`, the key `notes`, and optionally the key `candidate`, and with no other key. An empty list SHALL be a correct value, and it SHALL be different from an omitted field. The order of the items SHALL be part of the value. Two items MAY be equal. The field SHALL be able to be a field of a component of an entity or of an asset.

#### Scenario: A list of two items

- **WHEN** an `image-list` field of the entity `snap` holds `[{ "image": H1, "candidate": first, "notes": {} }, { "image": H2, "notes": { "changed": 12 } }]`
- **THEN** the model is correct, and the value holds the two items in that order

#### Scenario: An empty list

- **WHEN** an `image-list` field holds `[]`
- **THEN** the model is correct, and the component holds the field with the value `[]`

#### Scenario: A value that is not a list

- **WHEN** an `image-list` field holds one item object, not in a list
- **THEN** the model is not correct, and the problem names the entity, the field, and the type `image-list`

#### Scenario: An item that is not an object

- **WHEN** an `image-list` field holds the hash `H1` as a string at the index `0`
- **THEN** the model is not correct, and the problem names the entity, the field, and the index `0`

#### Scenario: An item with a different key

- **WHEN** the item at the index `1` has the key `reason`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `1`, and the key `reason`

#### Scenario: The same item two times

- **WHEN** an `image-list` field holds two items with the same `image`, the same `candidate`, and the same `notes`
- **THEN** the model is correct

### Requirement: The image of an item is a content hash

The `image` of an item SHALL be a content hash, by the rules of a `bytes` value. The validation of the model SHALL NOT check that bytes with the hash exist.

#### Scenario: A hash in uppercase

- **WHEN** the item at the index `0` has an `image` with uppercase hexadecimal digits
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and `image`

#### Scenario: No image

- **WHEN** the item at the index `0` has no key `image`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and `image`

### Requirement: The candidate of an item is an asset of the same model

The `candidate` of an item SHALL be the ID of an asset of the same model, by the rules of an `asset` value. An item with no `candidate` SHALL be correct. Each item with a `candidate` SHALL be one use of that asset.

#### Scenario: A candidate that names no asset

- **WHEN** the item at the index `1` has `candidate` `a_00000000-0000-4000-8000-000000000000`, and no asset of the model has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, the index `1`, `candidate`, and the ID

#### Scenario: A candidate with the value undefined

- **WHEN** the item at the index `0` has the key `candidate` with the value `undefined`
- **THEN** the model is correct, and the item of the model has no key `candidate`

#### Scenario: A candidate that is an entity ID

- **WHEN** the item at the index `0` has the ID of an entity as `candidate`
- **THEN** the model is not correct, and the problem names the index `0`, `candidate`, and the prefix `a_`

#### Scenario: Two items of one candidate

- **WHEN** two items name the asset `first` as `candidate`
- **THEN** the model is correct

### Requirement: The notes of an item are a record of simple values

The `notes` of an item SHALL be an object. Each key SHALL be a text that is not empty. Each value SHALL be a string, a finite number, or a boolean. An empty object SHALL be correct. The order of the keys SHALL NOT be part of the value.

#### Scenario: A note with a number and a note with a text

- **WHEN** the item has `notes` `{ "changed": 12, "dropped": "fills 40 %" }`
- **THEN** the model is correct

#### Scenario: A note with an object

- **WHEN** the item at the index `0` has `notes` `{ "size": { "width": 32 } }`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and the note `size`

#### Scenario: A note named **proto**

- **WHEN** the item has `notes` with the own key `__proto__` and the value `1`
- **THEN** the model is correct, and the notes of the item of the model have the own key `__proto__` with the value `1`

#### Scenario: No notes

- **WHEN** the item at the index `0` has no key `notes`
- **THEN** the model is not correct, and the problem names the index `0` and `notes`

#### Scenario: Notes in a different key order

- **WHEN** a value holds `{ "a": 1, "b": 2 }` as notes, and a second value is equal except for `{ "b": 2, "a": 1 }`
- **THEN** `isEqual` gives `true` for the two values

### Requirement: An image-list field has no accept and no requires

An `image-list` field SHALL NOT have `accept` or `requires`. A field with one of them SHALL make the model incorrect, with the problem of a field of a type that does not have that key.

#### Scenario: An image-list field with requires

- **WHEN** an `image-list` field has `requires` with the ID of a component type
- **THEN** the model is not correct, and the problem names the field, `requires`, and the types `asset`, `asset-list`, and `component`

#### Scenario: An image-list field with accept

- **WHEN** an `image-list` field has `accept: ["image/png"]`
- **THEN** the model is not correct, and the problem names the field, `accept`, and the type `bytes`

### Requirement: A list of images and one image do not meet each other

A requirement item of a `component` field MAY have the type `image-list`, and SHALL have no `accept`. Such an item SHALL match only an `image-list` field. An item of the type `bytes` SHALL NOT match an `image-list` field. A reference whose target does not meet its requirement for this reason SHALL be a reference that is not valid.

#### Scenario: A list into one image

- **WHEN** a `component` field requires `[{ "name": "images", "type": "image-list" }]`, and it names an `Image` component whose field `images` has the type `bytes`
- **THEN** the model is correct with a warning that names the component and `"images" of the type "image-list"`

#### Scenario: One image into a list

- **WHEN** a `component` field requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and it names a component whose field `image` has the type `image-list`
- **THEN** the model is correct with a warning that names the component and `"image" of the type "bytes" that accepts "image/*"`

#### Scenario: A list into a list

- **WHEN** a `component` field requires `[{ "name": "images", "type": "image-list" }]`, and it names a component whose field `images` has the type `image-list`
- **THEN** the model is correct with no warning

#### Scenario: An image-list item with accept

- **WHEN** a requirement item has the type `image-list` and `accept: "image/*"`
- **THEN** the model is not correct, and the problem names the item and `accept`
