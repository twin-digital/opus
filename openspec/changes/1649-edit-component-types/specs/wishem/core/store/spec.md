## ADDED Requirements

### Requirement: An input sets the label of a component type

The input `set-component-type-label` SHALL hold `componentType`, the ID of a component type, and `label`, a string. The store SHALL give that definition the new label, and SHALL keep the ID, the fields, each entity, and each asset. An equal label SHALL keep the part. The store SHALL refuse the input when no type has the ID, when `label` is not a string, and when the model after it is not correct.

#### Scenario: A new label

- **WHEN** the store holds the sample product and gets `set-component-type-label` for `Color` with the label `Tint`
- **THEN** the definition with the ID of `Color` has the label `Tint` and the same fields, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: The same label

- **WHEN** the store gets `set-component-type-label` for `Color` with the label `Color`
- **THEN** the part is the same object as before

#### Scenario: A label that another type has

- **WHEN** the store holds the types `Color` and `Sprite`, and gets `set-component-type-label` for `Color` with the label `Sprite`
- **THEN** the store refuses the input with the problem of the validation that names the label `Sprite`, and the part is the same object as before

#### Scenario: An empty label

- **WHEN** the store gets `set-component-type-label` for `Color` with the label `""`
- **THEN** the store refuses the input with the problem of the validation for the label, and the part is the same object as before

#### Scenario: A type that does not exist

- **WHEN** the store gets `set-component-type-label` with an ID that no component type has
- **THEN** the store refuses the input with the problem `No component type has the ID "<ID>"` at the path `payload`, `componentType`

### Requirement: An input sets the label of a field

The input `set-field-label` SHALL hold `componentType` and `field`, the IDs of a type and of one of its fields, and `label`, a string. The store SHALL give that field the new label, and SHALL keep its ID, its other keys, its position, and each value. An equal label SHALL keep the part. The store SHALL refuse the input when the type or the field does not exist, when `label` is not a string, and when the model after it is not correct.

#### Scenario: A new label

- **WHEN** the `Color` component of the sample entity has the value `#1d4ed8` for the field `color`, and the store gets `set-field-label` for that field with the label `tint`
- **THEN** the field has the label `tint`, the same ID, and the same type, and the `Color` component still has the value `#1d4ed8`

#### Scenario: A field that does not exist

- **WHEN** the store gets `set-field-label` for `Color` with an ID that is not a field of `Color`
- **THEN** the store refuses the input with the problem `The component type "Color" has no field with the ID "<ID>"` at the path `payload`, `field`

#### Scenario: A label that a requirement names

- **WHEN** a `component` field of a type has `requires` with the name `tint`, a value of that field names a component whose field `tint` meets it, and the store gets `set-field-label` that changes the label `tint` to `hue`
- **THEN** the store applies the input, the field has the label `hue`, and `validateModel` of the new part gives a warning with the text `which has no field` for the value of the `component` field

#### Scenario: A rewind restores the label

- **WHEN** a hub with a store applies `set-field-label` for `color` with the label `tint`, and then `hub/rewind` to the sequence number before that input
- **THEN** the field has the label `color` again

### Requirement: The label inputs are in the record

Each input of `set-component-type-label` and `set-field-label` SHALL be in the record with its source, and a replay of the record SHALL give the same part.

#### Scenario: A replay

- **WHEN** a hub with a store applies one input of each of the two types, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub
