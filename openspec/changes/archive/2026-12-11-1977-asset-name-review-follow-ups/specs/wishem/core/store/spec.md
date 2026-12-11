## MODIFIED Requirements

### Requirement: An empty name clears the name of an asset

When the name with no spaces at its ends is empty, the store SHALL clear each `Name` field of the asset that holds a value, so that the asset has no name. The store SHALL add no component type and no component, and SHALL keep each component. When no `Name` field of the asset holds a value, the store SHALL give the same part object.

#### Scenario: A clear

- **WHEN** the `Name` component of `ring` holds `Gold ring`, and the store gets `set-asset-name` for `ring` with the name `  `
- **THEN** the component holds no value for the `Name` field, and `ring` keeps the component

#### Scenario: Two Name values

- **WHEN** two `Name` fields of `ring` hold `Ring` and `Gold ring`, and the store gets `set-asset-name` for `ring` with the name ``
- **THEN** neither field holds a value, and `ring` has no name

#### Scenario: No name to clear

- **WHEN** `ring` has no `Name` field, and the store gets `set-asset-name` for `ring` with the name `` and no `ids`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A Name value of spaces

- **WHEN** the only `Name` field of `ring` holds `   `, and the store gets `set-asset-name` for `ring` with the name ``
- **THEN** the hub accepts the input, the `Name` field holds no value, and the part is a new object

## ADDED Requirements

### Requirement: The store refuses a type ID that exists in a name input

When `set-asset-name` must add the type `Name`, and a component type of the model has the ID `ids.componentType`, the store SHALL refuse the input with one problem `A component type has the ID "<ID>"` at the path `payload`, `ids`, `componentType`. The part SHALL be the same object as before.

#### Scenario: A type ID that exists

- **WHEN** the model has no type `Name`, the asset `ring` has no `Name` field, and the store gets `set-asset-name` for `ring` with the name `Gold ring` and an `ids.componentType` that the type `Image` has
- **THEN** the store refuses the input with one problem `A component type has the ID "<ID>"` at the path `payload`, `ids`, `componentType`, and the part is the same object as before
