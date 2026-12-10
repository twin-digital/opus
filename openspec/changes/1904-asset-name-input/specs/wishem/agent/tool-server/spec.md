## ADDED Requirements

### Requirement: The tool query gives the name of each asset

Each asset in the result of `query` SHALL have `name`, the name of the asset by the rule of the requirement "The name field of an asset" of `wishem/core/store`, when the asset has a name. An asset with no name SHALL NOT have the key `name`. The argument `componentType` SHALL NOT change the name: the name comes from all the components of the asset.

#### Scenario: An asset with a name

- **WHEN** the target holds the asset `ring` whose `Name` component holds `Gold ring`, and a client calls `query`
- **THEN** the asset `ring` in the result has `name: "Gold ring"`

#### Scenario: An asset with no name

- **WHEN** the target holds an asset with only an `Image` component, and a client calls `query`
- **THEN** that asset in the result has no key `name`

#### Scenario: A filter that hides the Name component

- **WHEN** the asset `ring` has an `Image` component and a `Name` component that holds `Gold ring`, and a client calls `query` with `componentType` set to the ID of `Image`
- **THEN** the asset `ring` in the result has only its `Image` component and `name: "Gold ring"`
