## ADDED Requirements

### Requirement: A list of assets waits for its assets and is cleared before a removal

An `asset-list` value SHALL wait for its `store/set-field` until each asset that it names is in the product construct and holds the component that the field requires. An `asset-list` value that blocks a removal of an asset or of a component SHALL be cleared before that removal. The store SHALL accept each input, and the live values of the other fields SHALL stay.

#### Scenario: A list that names a new asset

- **WHEN** one change of the product adds the asset `second` and adds its ID to the `asset-list` field `frames` of a kept entity
- **THEN** the construct gets `store/add-asset` for `second` before the `store/set-field` of `frames`, and the store accepts each input

#### Scenario: A removed asset and a removed owner of the list

- **WHEN** one change removes the asset `first` and removes the entity whose `frames` list holds the ID of `first`
- **THEN** the construct gets `store/remove-entity` of the owner before `store/remove-asset` of `first`, with no `store/clear-field` of `frames`, and the store accepts each input

#### Scenario: A list item that loses its required component

- **WHEN** one change removes the `Image` component of a kept asset and removes the entity whose `frames` list, which requires `Image`, names the asset
- **THEN** the construct gets `store/clear-field` of `frames` before `store/remove-component` of the `Image` component, and the store accepts each input
