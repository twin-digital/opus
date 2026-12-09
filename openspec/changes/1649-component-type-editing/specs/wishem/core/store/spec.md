# Spec Delta

## ADDED Requirements

### Requirement: An input sets the label of a component type or of a field

The input `set-label` SHALL hold `componentType`, the ID of a component type, an optional `field`, the ID of a field of that type, and `label`. The store SHALL set the label of the field, or of the type when there is no `field`. No other key of a definition and no value of a component SHALL change. The store SHALL refuse the input when the type or the field does not exist, and when the model after it is not correct.

#### Scenario: The label of a component type

- **WHEN** the store holds the sample product and gets `set-label` for `Color` with the label `Tint`
- **THEN** the definition with the ID of `Color` has the label `Tint` and the same fields, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: The label of a field keeps its values

- **WHEN** the `Color` component has the value `#1d4ed8` for the field `color`, and the store gets `set-label` for `Color` with the field `color` and the label `shade`
- **THEN** the field with the ID of `color` has the label `shade`, and the `Color` component has the value `#1d4ed8` for that field ID

#### Scenario: A field that does not exist

- **WHEN** the store gets `set-label` for `Color` with an ID that is not a field of `Color`
- **THEN** the store refuses the input with the problem `The component type "Color" has no field with the ID "<ID>"` at the path `payload`, `field`, and the part is the same object as before

#### Scenario: A component type that does not exist

- **WHEN** the store gets `set-label` with an ID that no component type has
- **THEN** the store refuses the input with the problem `No component type has the ID "<ID>"` at the path `payload`, `componentType`

#### Scenario: An empty label

- **WHEN** the store gets `set-label` for `Color` with the label `""`
- **THEN** the store refuses the input with the problem of the validation at the path of the label, and the part is the same object as before

#### Scenario: The same label

- **WHEN** the store gets `set-label` for `Color` with the label `Color`
- **THEN** the part is the same object as before

#### Scenario: A rewind restores the label

- **WHEN** a hub with a store applies `set-label` for `Color` with the label `Tint`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definition of `Color` has the label `Color` again

#### Scenario: A replay

- **WHEN** a hub with a store applies `set-label` for `Color` with the label `Tint`, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub
