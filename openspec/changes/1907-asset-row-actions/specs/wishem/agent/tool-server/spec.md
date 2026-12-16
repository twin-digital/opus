# Spec Delta

## ADDED Requirements

### Requirement: setAssetName sets the name of an asset

The tool server SHALL have the tool `setAssetName` with the arguments `target`, `asset`, and `name` (a string). The tool SHALL send one `<store>/set-asset-name` input with the asset, the name, and new IDs `ct_<UUID>`, `fld_<UUID>`, and `c_<UUID>` in `ids`. The result SHALL give the asset and its name. The description SHALL say that an empty name clears the name.

#### Scenario: Name an asset with no Name field

- **WHEN** the asset `ring` has only an `Image` component, and a client calls `setAssetName` for `ring` with the name `Gold ring`
- **THEN** the result is `ok`, the hub applies one `set-asset-name` input with the wish ID as its source, and `query` gives `name: "Gold ring"` for `ring`

#### Scenario: A rename

- **WHEN** the asset `ring` has the name `Gold ring`, and a client calls `setAssetName` with the name `Iron ring`
- **THEN** `query` gives `name: "Iron ring"`, and the asset has no second `Name` component

#### Scenario: An empty name

- **WHEN** the asset `ring` has the name `Gold ring`, and a client calls `setAssetName` with the name `""`
- **THEN** the asset in the result of `query` has no key `name`

#### Scenario: An asset that is not there

- **WHEN** a client calls `setAssetName` with an asset ID that the target does not hold
- **THEN** the result is an error result with the problem of the store, and the record holds no new input

#### Scenario: One undo removes the name

- **WHEN** the model has no type `Name`, a wish calls `setAssetName` for an asset, and the designer undoes the wish
- **THEN** the asset has no `Name` component and no name, and the definitions have no new type
