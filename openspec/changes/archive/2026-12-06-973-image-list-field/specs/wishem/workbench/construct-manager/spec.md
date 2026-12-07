# Spec Delta

## ADDED Requirements

### Requirement: A list of images waits for its candidates and is cleared before a removal

An `image-list` value SHALL wait for its `store/set-field` until each asset that the `candidate` of an item names is in the product construct. An `image-list` value that blocks the removal of an asset SHALL be cleared before that removal. The store SHALL accept each input, and the live values of the other fields SHALL stay.

#### Scenario: A list that names a new candidate

- **WHEN** one change of the product adds the asset `second` and sets `images` of a kept entity to a list whose item names `second` as `candidate`
- **THEN** the construct gets `store/add-asset` for `second` before the `store/set-field` of `images`, and the store accepts each input

#### Scenario: A removed candidate of a kept list

- **WHEN** one change removes the asset `first` and sets `images` of a kept entity from a list whose item names `first` to a list with no candidate
- **THEN** the construct gets the `store/set-field` of the new list before `store/remove-asset` of `first`, and the store accepts each input

#### Scenario: A removed candidate and a removed component that holds the list

- **WHEN** one change removes the asset `first` and removes the `Step` component of a kept entity, whose `images` names `first`
- **THEN** the construct gets `store/remove-component` of `Step` before `store/remove-asset` of `first`, and the store accepts each input

#### Scenario: A list with no candidate

- **WHEN** one change sets `images` of a kept entity to a list whose items have no `candidate`
- **THEN** the construct gets one `store/set-field` of `images`, and the live values of the other fields stay
