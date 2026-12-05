## MODIFIED Requirements

### Requirement: An input adds a reference to a list

The input `add-reference` SHALL hold the ID of a component, the ID of a `reference-list` or `asset-list` field of the component type of that component, and the ID `reference` of an entity or, for an `asset-list` field, of an asset. The store SHALL add `reference` at the end of the list. When the field has no value, the store SHALL set the list with that one ID. When the list holds `reference`, the store SHALL accept the input and SHALL give the same part object.

#### Scenario: A third card

- **WHEN** the `cards` field of `deck` holds the IDs of `goat` and `owl`, and the store gets `add-reference` with the ID of `wolf`
- **THEN** the field holds the IDs of `goat`, `owl`, and `wolf` in that order, and each other entity is the same object as before

#### Scenario: A field with no value

- **WHEN** the component of `deck` omits the `cards` field, and the store gets `add-reference` with the ID of `goat`
- **THEN** the field holds the list of the one ID of `goat`

#### Scenario: An ID that the list holds

- **WHEN** the `cards` field of `deck` holds the ID of `goat`, and the store gets `add-reference` with the ID of `goat`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A second candidate

- **WHEN** the `asset-list` field `outputs` of `generator` holds the ID of the asset `first`, and the store gets `add-reference` with the ID of the asset `second`
- **THEN** the field holds the IDs of `first` and `second` in that order, and each asset is the same object as before

#### Scenario: An asset with no required component

- **WHEN** the field `outputs` requires `Image`, and the store gets `add-reference` with the ID of an asset that has no `Image` component
- **THEN** the store refuses the input with a problem that names the field, the asset, and the label `Image`, and the part is the same object as before

### Requirement: An input removes a reference from a list

The input `remove-reference` SHALL hold the same keys as `add-reference`. The store SHALL remove `reference` from the list, and SHALL keep the order of the other items. A list with no item after the removal SHALL stay as `[]`. When the list does not hold `reference`, or the field has no value, the store SHALL accept the input and SHALL give the same part object.

#### Scenario: A card is removed

- **WHEN** the `cards` field of `deck` holds the IDs of `goat`, `owl`, and `wolf`, and the store gets `remove-reference` with the ID of `owl`
- **THEN** the field holds the IDs of `goat` and `wolf` in that order

#### Scenario: The last card is removed

- **WHEN** the `cards` field of `deck` holds only the ID of `goat`, and the store gets `remove-reference` with the ID of `goat`
- **THEN** the field holds `[]`

#### Scenario: An ID that the list does not hold

- **WHEN** the `cards` field of `deck` does not hold the ID of `wolf`, and the store gets `remove-reference` with the ID of `wolf`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A candidate is removed from the list

- **WHEN** the `asset-list` field `outputs` holds the IDs of the assets `first`, `second`, and `third`, and the store gets `remove-reference` with the ID of `second`
- **THEN** the field holds the IDs of `first` and `third` in that order, and the asset `second` is still in the model

### Requirement: The store refuses a list input that it cannot apply

The store SHALL refuse `add-reference` and `remove-reference` when a key of the payload is not a string, when no component of the model has the ID `component`, when the field is not a field of the component type of the component, or when the field does not have the type `reference-list` or `asset-list`. The store SHALL refuse `add-reference` when no entity (asset for `asset-list`) has the ID `reference`. Each problem SHALL name the key of the payload or the place in the model.

#### Scenario: A field of a different type

- **WHEN** the store gets `add-reference` for the `string` field `name` of `deck`
- **THEN** the store refuses the input with a problem that names the field and the types `reference-list` and `asset-list`, and the part is the same object as before

#### Scenario: An ID that no entity has

- **WHEN** the store gets `add-reference` with the ID `e_00000000-0000-4000-8000-000000000000`, and no entity has that ID
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A payload with no reference

- **WHEN** an input subsystem sends `store/remove-reference` with a payload that has no `reference` key
- **THEN** the result of the hub is a rejection with the reason `invalid` and a problem whose path is `payload` and `reference`

#### Scenario: A component that does not exist

- **WHEN** the store gets `remove-reference` with a component ID that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `component` that names the ID

#### Scenario: An ID that no asset has

- **WHEN** the store gets `add-reference` for an `asset-list` field with the ID `a_00000000-0000-4000-8000-000000000000`, and no asset has that ID
- **THEN** the store refuses the input with the problem `No asset has the ID "a_00000000-0000-4000-8000-000000000000"` at the path `payload`, `reference`, and the part is the same object as before

#### Scenario: An entity ID for a list of assets

- **WHEN** the store gets `add-reference` for an `asset-list` field with the ID of an entity
- **THEN** the store refuses the input with a problem at the path `payload`, `reference`, and the part is the same object as before

### Requirement: An input removes an asset

The input `remove-asset` SHALL hold the ID of one asset. The store SHALL remove that asset. The store SHALL refuse the input when no asset has that ID, and when an `asset` field or an item of an `asset-list` field of an entity or of a different asset names that asset. An asset whose own field names it SHALL be removed.

#### Scenario: An asset is removed

- **WHEN** the store holds two assets and gets `remove-asset` with the ID of the first one
- **THEN** the part holds only the second asset, and each entity is the same object as before

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-asset` with an ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: An asset that an entity uses

- **WHEN** an `asset` field of the entity `hero` names the asset `ring`, and the store gets `remove-asset` for `ring`
- **THEN** the store refuses the input with a problem that names `hero`, the field, and the ID of `ring`, and the part is the same object as before

#### Scenario: An asset that a different asset uses

- **WHEN** an `asset` field of the asset `sheet` names the asset `palette`, and the store gets `remove-asset` for `palette`
- **THEN** the store refuses the input with a problem that names `sheet`, the field, and the ID of `palette`

#### Scenario: An asset after the clear of its use

- **WHEN** the store applied `clear-field` for the only `asset` field that names `ring`, and then gets `remove-asset` for `ring`
- **THEN** the store removes `ring`

#### Scenario: An asset in a list

- **WHEN** the `asset-list` field `outputs` of the entity `generator` holds the ID of the asset `first`, and the store gets `remove-asset` for `first`
- **THEN** the store refuses the input with a problem that names `generator`, the field, the index of the item, and the ID of `first`, and the part is the same object as before

#### Scenario: An asset after its removal from the list

- **WHEN** the store applied `remove-reference` of `first` from the only list that names `first`, and then gets `remove-asset` for `first`
- **THEN** the store removes `first`

## ADDED Requirements

### Requirement: A list of assets blocks the removal of a component that it requires

The store SHALL refuse `remove-component` when the model after it has an item of an `asset-list` field that names an asset with no component of the type that the field requires.

#### Scenario: The only image of a candidate

- **WHEN** the field `outputs` requires `Image`, its item at the index `0` names the asset `first`, and the store gets `remove-component` with the ID of the only `Image` component of `first`
- **THEN** the store refuses the input with a problem that names the entity, the field `outputs`, the index `0`, the ID of `first`, and the label `Image`, and the part is the same object as before

### Requirement: A rewind restores a list of assets

The inputs `add-reference` and `remove-reference` on an `asset-list` field SHALL be in the record, and a rewind and a replay SHALL give the same list as the first run.

#### Scenario: A rewind after an add and a remove

- **WHEN** a hub with a store applies `add-reference` of `second` to a list that holds `first`, then `remove-reference` of `first`, and then `hub/rewind` to the sequence number before the `remove-reference`
- **THEN** the list holds the IDs of `first` and `second` in that order, which differs from the list `[second]` before the rewind

#### Scenario: A replay

- **WHEN** a second hub with a store applies the record of the first hub
- **THEN** the part of the second store is equal to the part of the first store
