## ADDED Requirements

### Requirement: An input writes a list of field values

The input `write-fields` SHALL hold a list `writes`. Each item SHALL be a `set-field` write or a `clear-field` write, with the payload of that input. The store SHALL apply the writes in order, and a write SHALL read the writes before it. The part after the input SHALL be equal to the part after the same writes as single inputs in the same order. When no write changes a value, the part SHALL be the same object as before. `storeInputs(id).writeFields({ writes })` SHALL make the input.

#### Scenario: Two writes through the hub

- **WHEN** an input subsystem sends `store/write-fields` with a `set-field` of `x` to 12 and a `set-field` of `y` to 34 of one component
- **THEN** the result is `ok`, and the component holds `x` 12 and `y` 34

#### Scenario: Two writes of one field

- **WHEN** the list sets `x` to 1 and then sets `x` to 2
- **THEN** the component holds `x` 2

#### Scenario: A set and then a clear

- **WHEN** the list sets `x` to 1 and then clears `x`
- **THEN** the component has no value for `x`

#### Scenario: No change

- **WHEN** each write of the list sets the value that the field already holds
- **THEN** the part is the same object as before

#### Scenario: An empty list

- **WHEN** the store gets `write-fields` with an empty list
- **THEN** the part is the same object as before

#### Scenario: The other entities

- **WHEN** a reader keeps the part, and the store applies a list that writes two components of one entity
- **THEN** the earlier part holds the earlier values, and each other entity is the same object in the two parts

### Requirement: A refused write refuses the whole list

When the store refuses a write of the list, it SHALL refuse the whole input with the problems of the first refused write, and the part SHALL be the same object as before. A problem path that starts with `payload` SHALL start with `payload`, `writes`, the index of the write, and `payload`. Each other problem path SHALL stay the same.

#### Scenario: A refused write in the list

- **WHEN** the list sets `x` to 56 and then sets the `number` field `y` to `"far"`
- **THEN** the hub refuses the input with the reason `invalid`, the problem names the field `y` and the type `number` with the path of the model, `x` keeps its value, and the record does not hold the input

#### Scenario: A component that does not exist

- **WHEN** the second write of the list names a component that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `writes`, 1, `payload`, `component`

#### Scenario: A payload with no list

- **WHEN** the store gets `write-fields` with no `writes` list, or with an item whose type is `add-entity`
- **THEN** the store refuses the input with a problem at `payload`, `writes`, or at `payload`, `writes`, the index of the item, `type`

### Requirement: A scalar write needs no check of the whole model

For a `set-field` of a field of the type `string`, `number`, or `boolean` with a value that agrees with the type, and for a `clear-field` of a field of one of these types, the store SHALL NOT run `validateModel`. This SHALL apply to the inputs `set-field` and `clear-field` and to each write of `write-fields`. The part and the problems SHALL be the same as with the check of the whole model.

#### Scenario: A number

- **WHEN** the store gets `set-field` with the value 3 for a `number` field, and `write-fields` with 18 writes of numbers
- **THEN** the store runs `validateModel` 0 times, and the part is equal to the model with these values after `validateModel`

#### Scenario: A value of an incorrect type

- **WHEN** the store gets `set-field` with the text `"far"` for a `number` field, or `NaN`, or `Infinity`
- **THEN** the store refuses the input with the same message and the same path as the check of the whole model

#### Scenario: A reference

- **WHEN** the store gets `set-field` for a `reference` field
- **THEN** the store runs `validateModel` 1 time

### Requirement: A list of writes and the byte index

A store with a byte index SHALL check a `write-fields` input against the byte index with the same result as the same writes as single inputs. When each write of the list is a scalar write, the store SHALL check the byte index one time, after the last write.

#### Scenario: A hash that the index lacks

- **WHEN** the model of a store with a byte index holds a `bytes` value that the index does not hold, and the store gets `write-fields` with two writes of numbers
- **THEN** the store refuses the input, as it refuses each of the two writes as a single input

### Requirement: The input write-fields is in the record

Each input `write-fields` SHALL be in the record with its source, and a replay of the record SHALL give the same part. A rewind to the position before the input SHALL restore each value that the input changed.

#### Scenario: A replay

- **WHEN** a hub with a store applies `write-fields`, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

#### Scenario: A rewind

- **WHEN** a hub applies `write-fields` that changes `x` from 101 to 12 and `y` from 33 to 34, and then rewinds to the position before the input
- **THEN** the component holds `x` 101 and `y` 33
