# Spec Delta

## ADDED Requirements

### Requirement: The store accepts a reference that is not valid

The store SHALL accept an input after which a `component` value is a reference that is not valid, and the part SHALL hold the value. The store SHALL refuse an input after which a `component` value does not have the form of a component ID, with the problem of the validation.

#### Scenario: A value that names no component

- **WHEN** a `set-field` input sets a `component` field to `c_00000000-0000-4000-8000-000000000000`, and no component has that ID
- **THEN** the store accepts the input, and the part holds the value

#### Scenario: A value of the wrong form

- **WHEN** a `set-field` input sets a `component` field to `e_99969ed3-f499-4dbb-bf6d-958db4542884`
- **THEN** the store refuses the input, and the problem names the field and the prefix `c_`

#### Scenario: A clear of a reference

- **WHEN** a `clear-field` input clears a `component` field
- **THEN** the store accepts the input, and the component has no value for the field

### Requirement: A removal does not depend on a component reference

The store SHALL NOT refuse an input because a `component` value names a thing that the input removes or changes. Each `component` value SHALL keep its value after such an input.

#### Scenario: The removal of the target component

- **WHEN** a `component` field names a component of an entity, and a `remove-component` input removes that component
- **THEN** the store accepts the input, and the field keeps its value

#### Scenario: The removal of the asset of the target

- **WHEN** a `component` field names a component of an asset, no `asset` field names the asset, and a `remove-asset` input removes the asset
- **THEN** the store accepts the input, and the field keeps its value

#### Scenario: The removal of a required field

- **WHEN** a `component` field requires the field `image`, and a `remove-field` input removes the field `image` from the component type of the target
- **THEN** the store accepts the input, and the field keeps its value

### Requirement: The changes of a component reference are in the record

Each input that changes a `component` value, or that removes its target, SHALL be in the record of the hub. A rewind to the sequence number before such an input SHALL give back the value or the target of that time.

#### Scenario: A rewind of a new target

- **WHEN** a `set-field` input changes a `component` field from the component `C1` to the component `C2`, and a `hub/rewind` goes to the sequence number before that input
- **THEN** the part holds `C1` for the field

#### Scenario: A rewind of the removal of a target

- **WHEN** a `remove-asset` input removes the asset that holds the target of a reference, and a `hub/rewind` goes to the sequence number before that input
- **THEN** the part holds the asset and its component again, and the reference is valid again
