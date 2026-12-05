# Spec Delta

## ADDED Requirements

### Requirement: An input replaces the definitions

The input `replace-definitions` SHALL hold `definitions`, a list of component types. The store SHALL replace the definitions of the model with that list in one step, and SHALL keep the entities, the assets, and their order. Each value whose field the new list holds with the same `type`, `accept`, and `requires` SHALL keep its value. A change of a label or of an order SHALL keep each value.

#### Scenario: A new label

- **WHEN** the `Counter` component holds the count `25`, and the store gets `replace-definitions` in which the label of `Counter` is `Ticks`
- **THEN** the definition of `Counter` has the label `Ticks`, the `Counter` component holds `25`, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: A new field and a new type

- **WHEN** the store gets `replace-definitions` with the definitions of the model, a new field `step` of the type `number` in `Counter`, and a new component type `Speed` at the end
- **THEN** the definitions hold `step` and `Speed`, the `Counter` component holds its count and no value for `step`, and the list of the entities is the same object as before

#### Scenario: A rewind restores the definitions

- **WHEN** a hub with a store applies `replace-definitions` that adds the type `Speed`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definitions of the part have no type `Speed`

### Requirement: A replacement of the definitions removes the values of a changed field

The store SHALL remove each value whose field the new list does not hold in the type of its component, or holds with a different `type`, `accept`, or `requires`, in each component of an entity and of an asset. Each entity and each asset with no removed value SHALL be the same object as before.

#### Scenario: A removed field

- **WHEN** the `Color` component holds `#1d4ed8`, and the store gets `replace-definitions` in which `Color` has no field `color`
- **THEN** the `Color` component has no value, and the `Counter` component is the same object as before

#### Scenario: A field with a new type

- **WHEN** the `Counter` component holds the count `25`, and the store gets `replace-definitions` in which the field `count` of `Counter` has the type `string`
- **THEN** the `Counter` component has no value for `count`

#### Scenario: A value of an asset

- **WHEN** the `Image` component of an asset holds the hash `H1`, and the store gets `replace-definitions` in which the field `bytes` of `Image` accepts only `audio/*`
- **THEN** the `Image` component of the asset has no value, and the list of the entities is the same object as before

### Requirement: The store refuses a replacement of the definitions that it cannot apply

The store SHALL refuse `replace-definitions` when the payload is not an object, when it has no list `definitions`, and when the model after it is not correct. A component whose type the new list does not hold makes the model not correct. A refused input SHALL leave the part as it was.

#### Scenario: A payload that is not an object

- **WHEN** the store gets `replace-definitions` with the payload `5`
- **THEN** the store refuses the input with the problem `The payload is not an object` at the path `payload`

#### Scenario: No list

- **WHEN** the store gets `replace-definitions` with the payload `{}`
- **THEN** the store refuses the input with the problem `The payload has no "definitions" list` at the path `payload`, `definitions`

#### Scenario: A type that a component has

- **WHEN** the store gets `replace-definitions` with no type `Color`, and the sample entity has a `Color` component
- **THEN** the store refuses the input with the problem of the validation for that component, and the part does not change

### Requirement: The input replace-definitions is in the record

Each input `replace-definitions` SHALL be in the record with its source, and a replay of the record SHALL give the same part.

#### Scenario: A replay

- **WHEN** a hub with a store applies `set-field` that sets the count to `25`, and then `replace-definitions` that removes the field `color`, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub, and it holds the count `25` and no color
