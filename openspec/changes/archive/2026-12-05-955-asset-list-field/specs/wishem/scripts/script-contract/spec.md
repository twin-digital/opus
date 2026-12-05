## ADDED Requirements

### Requirement: The type of an asset-list field in a script is a list of strings

The generated interface `Props` of a script SHALL give a member of an `asset-list` field the type `readonly string[] | undefined`. A member of a requirement item of the type `asset-list` in `Refs` SHALL have the same type. A handler SHALL get the value of the field as it is: the list of asset IDs in its order, or no value.

#### Scenario: A script with an asset-list field

- **WHEN** the generator runs for a script sidecar whose prop map names the field `outputs` of the type `asset-list`
- **THEN** the member is `readonly outputs: readonly string[] | undefined`

#### Scenario: A requirement item of the type asset-list

- **WHEN** the prop map names a `component` field with `requires: [{ "name": "outputs", "type": "asset-list" }]`
- **THEN** the member of that field in `Refs` is `{ readonly outputs: readonly string[] | undefined }`

#### Scenario: The value in a handler

- **WHEN** a handler runs for a component whose `asset-list` field holds the IDs of two assets
- **THEN** the prop of the field is the list of the two IDs in their order
