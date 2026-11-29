# Spec Delta

## ADDED Requirements

### Requirement: An input adds an asset

The input `add-asset` SHALL hold one asset with its ID and its components, and MAY hold an `index`. With no `index`, the store SHALL add the asset at the end of the list of assets. With an `index`, the store SHALL put the asset at that position. The store SHALL refuse the input when an asset with that ID exists, when `index` is not an integer from 0 to the number of assets, and when the model after it is not correct.

#### Scenario: A first asset

- **WHEN** the store holds the sample entity, the component type `Image`, and no asset, and gets `add-asset` with an asset that has one `Image` component with a correct hash
- **THEN** the part holds one asset with `enabled: true`, and each entity is the same object as before

#### Scenario: An asset at the start

- **WHEN** the store holds the assets `a` and `b` and gets `add-asset` with the asset `c` and the `index` 0
- **THEN** the part holds `c`, `a`, and `b` in this order, and `a` and `b` are the same objects as before

#### Scenario: An ID that exists

- **WHEN** the store gets `add-asset` with the ID of an asset that it holds
- **THEN** the store refuses the input with the problem `An asset has the ID "<ID>"` at the path `payload`, `asset`, `id`, and the part is the same object as before

#### Scenario: An index that is not correct

- **WHEN** the store holds two assets and gets `add-asset` with the `index` 3, -1, 1.5, or `"1"`
- **THEN** the store refuses the input with a problem at the path `payload`, `index`, and the part is the same object as before

#### Scenario: A payload with no asset

- **WHEN** the store gets `add-asset` with an empty payload
- **THEN** the store refuses the input with the problem `The payload has no "asset" object` at the path `payload`, `asset`

#### Scenario: A value that is not correct

- **WHEN** the store gets `add-asset` with an asset whose `bytes` field holds `"abc"`
- **THEN** the store refuses the input with a problem that names the field, and the part is the same object as before

### Requirement: A new asset has components with new IDs and flags

The store SHALL refuse `add-asset` when a component of an entity or of an asset of the model has the ID of one of the components of the new asset. An asset or a component of `add-asset` with no `enabled` SHALL be added with `enabled: true`.

#### Scenario: The ID of a component of an entity

- **WHEN** the store gets `add-asset` with an asset whose component has the ID of the `Counter` component of the sample entity
- **THEN** the store refuses the input with the problem `A component has the ID "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"` at the path `payload`, `asset`, `components`, `0`, `id`, and the part is the same object as before

#### Scenario: An asset with no flag

- **WHEN** the store gets `add-asset` with an asset and a component that have no `enabled` key
- **THEN** the part holds the asset and the component with `enabled: true`

### Requirement: An input removes an asset

The input `remove-asset` SHALL hold the ID of one asset. The store SHALL remove that asset. The store SHALL refuse the input when no asset has that ID, and when an `asset` field of an entity or of a different asset names that asset. An asset whose own field names it SHALL be removed.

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

### Requirement: An input sets the flag enabled of an asset

The input `set-asset-enabled` SHALL hold the ID of an asset and `enabled`, a boolean. The store SHALL set the flag `enabled` of that asset. The flags of its components SHALL NOT change. When the asset already has that value, the store SHALL accept the input and SHALL give the same part object. The store SHALL refuse the input when no asset has the ID, or when `enabled` is not a boolean.

#### Scenario: An asset is disabled

- **WHEN** the store holds an asset with `enabled: true`, and gets `set-asset-enabled` with its ID and `false`
- **THEN** the part holds the asset with `enabled: false`, and each of its components keeps `enabled: true`

#### Scenario: The same value

- **WHEN** an asset has `enabled: true`, and the store gets `set-asset-enabled` with `true`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: An asset that does not exist

- **WHEN** the store gets `set-asset-enabled` with an ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: A value that is not a boolean

- **WHEN** the store gets `set-asset-enabled` with `enabled: "false"`
- **THEN** the store refuses the input with a problem at the path `payload`, `enabled`, and the part is the same object as before

### Requirement: The inputs of a component apply to a component of an asset

The inputs `set-field`, `clear-field`, `add-reference`, `remove-reference`, and `set-component-enabled` SHALL find the component by its ID in the entities and in the assets. For a component of an asset, each rule of the input for a component of an entity SHALL apply. Each entity and each other asset SHALL be the same object as before.

#### Scenario: A new hash

- **WHEN** the `Image` component of an asset holds the hash `H1`, and the store gets `set-field` for its `bytes` field with the hash `H2`
- **THEN** the component holds `H2`, and each entity is the same object as before

#### Scenario: A use of a different asset

- **WHEN** an `asset` field of an entity names the asset `ring`, and the store gets `set-field` for that field with the ID of the asset `gem`
- **THEN** the field names `gem`

#### Scenario: An asset that does not have the required component type

- **WHEN** an `asset` field requires the component type `Image`, and the store gets `set-field` for that field with the ID of an asset that has no `Image` component
- **THEN** the store refuses the input with a problem that names the field and the label `Image`, and the part is the same object as before

#### Scenario: A clear of a hash

- **WHEN** the store gets `clear-field` for the `bytes` field of the `Image` component of an asset
- **THEN** the component holds no value for that field, and the asset keeps the component

#### Scenario: A disabled component of an asset

- **WHEN** the store gets `set-component-enabled` with the ID of the `Image` component of an asset and `false`
- **THEN** the component has `enabled: false`, and the asset keeps `enabled: true`

#### Scenario: A reference list of an asset

- **WHEN** a component of an asset has a `reference-list` field, and the store gets `add-reference` for it with the ID of the sample entity
- **THEN** the list holds the ID of the sample entity

### Requirement: An input adds a component to an asset

The input `add-component` SHALL be able to hold `asset`, the ID of an asset, in place of `entity`. The store SHALL then put the component in the list of that asset, with the rules of `add-component` for an entity: the position, the default `enabled: true`, and the refusals. The payload SHALL hold `entity` or `asset`, and not both.

#### Scenario: A second component of an asset

- **WHEN** the store gets `add-component` with the ID of an asset that has an `Image` component, a new `Image` component, and no `index`
- **THEN** the asset has two components, the last one is the new component with `enabled: true`, and each entity is the same object as before

#### Scenario: An asset that does not exist

- **WHEN** the store gets `add-component` with an asset ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: Two owners

- **WHEN** the store gets `add-component` with the keys `entity` and `asset`
- **THEN** the store refuses the input with the problem `The payload has the keys "entity" and "asset", and only one of them is allowed` at the path `payload`, and the part is the same object as before

### Requirement: An input removes a component of an asset

The input `remove-component` SHALL remove a component of an asset when the ID is the ID of a component of an asset. The other components of the asset SHALL keep their order. The store SHALL refuse the input when the model after it is not correct.

#### Scenario: A component of an asset is removed

- **WHEN** an asset has the components `Image` and `Pivot`, and the store gets `remove-component` with the ID of `Image`
- **THEN** the asset has only its `Pivot` component

#### Scenario: A component that a use requires

- **WHEN** an `asset` field of an entity requires the component type `Image` and names the asset `ring`, and the store gets `remove-component` with the ID of the only `Image` component of `ring`
- **THEN** the store refuses the input with a problem that names the entity, the field, and the label `Image`, and the part is the same object as before

### Requirement: An input removes a field also from the components of the assets

The input `remove-field` SHALL remove the value of the field from each component of that type of an asset, in the same step as the removal from the definition and from the components of the entities. Each entity and each asset with no component of that type SHALL be the same object as before.

#### Scenario: The bytes field of Image

- **WHEN** the `Image` component of an asset holds the hash `H1`, and the store gets `remove-field` for `Image` with the field `bytes`
- **THEN** the definition of `Image` has no field `bytes`, the `Image` component of the asset has no value, and each entity is the same object as before

#### Scenario: A rewind restores the hash

- **WHEN** a hub with a store applies `remove-field` for the field `bytes` of `Image`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definition of `Image` has the field `bytes` again, and the `Image` component of the asset holds `H1` again

### Requirement: An input removes no component type that a component of an asset has

The store SHALL refuse `remove-component-type` when a component of an asset has that type. Each problem for a component of an asset SHALL have the form of the problem for a component of an entity.

#### Scenario: A component type that an asset has

- **WHEN** the store gets `remove-component-type` with the ID of `Image`, and only the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f` has an `Image` component, `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`
- **THEN** the store refuses the input with the problem `The component type "Image" cannot be removed, because the component "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a" has that type` at the path `payload`, `componentType`, and the part is the same object as before

### Requirement: The inputs of the assets are in the record

Each input of `add-asset`, `remove-asset`, and `set-asset-enabled`, and each component input for a component of an asset, SHALL be in the record with its source. A replay of the record SHALL give the same part. A rewind SHALL restore the assets of the target.

#### Scenario: A replay

- **WHEN** a hub with a store applies `add-asset`, `set-field` of the hash of the asset from `H1` to `H2`, `set-asset-enabled` with `false`, and `remove-asset` of a second asset, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

#### Scenario: A rewind restores a hash

- **WHEN** a hub with a store applies `set-field` of the hash of an asset from `H1` to `H2`, and then `hub/rewind` to the sequence number before that input
- **THEN** the asset holds `H1` again

#### Scenario: A rewind restores a removed asset

- **WHEN** a hub with a store applies `remove-asset` of the asset `ring`, and then `hub/rewind` to the sequence number before that input
- **THEN** the part holds `ring` again, at its position and with its components

#### Scenario: A rewind restores the flag of an asset

- **WHEN** a hub with a store applies `set-asset-enabled` with `false`, and then `hub/rewind` to the sequence number before that input
- **THEN** the asset has `enabled: true` again

### Requirement: A link carries the assets of a store

A client of a link to a hub with a store SHALL get the assets of the store in the part of its `welcome` message, and the changed part after each input that changes an asset. An input that a client of a link sends SHALL be able to add, change, and remove an asset.

#### Scenario: The welcome message

- **WHEN** a client connects to the link of a hub whose store holds one asset
- **THEN** the part `store` of the `welcome` message holds that asset with its components

#### Scenario: An input through the link

- **WHEN** a client of the link sends `store/add-asset`
- **THEN** the result is accepted, and the `applied` message holds the part `store` with the new asset

## MODIFIED Requirements

### Requirement: The store is a model subsystem that holds one model

The store SHALL be a model subsystem of a hub. Its part of the joined state SHALL be one model, with the keys `definitions`, `entities`, and `assets`, in the form of `wishem/core/model`. The store SHALL have the ID `store` unless the code that makes it gives a different ID. The types of its inputs SHALL start with the ID of the store and a slash.

#### Scenario: A hub with a store

- **WHEN** a hub is made with a store that starts from the model of the base workbench
- **THEN** the joined state has the key `store`, and that part holds the component type `AppBar`, the entity of the app bar, and `assets: []`

#### Scenario: A store with a different ID

- **WHEN** a store is made with the ID `product`
- **THEN** its part is under the key `product`, and it applies the input type `product/set-field` and not `store/set-field`

### Requirement: A store starts from a correct model or from an empty model

The code that makes a store SHALL be able to give its first model. The store SHALL refuse to be made from a model that is not correct, with the list of problems. A store that is made with no model SHALL hold a model with no definitions, no entities, and no assets.

#### Scenario: A first model that is not correct

- **WHEN** a store is made from a model in which an entity has a component of a type that is not defined
- **THEN** the store is not made, and the error holds the problem

#### Scenario: No first model

- **WHEN** a store is made with no model
- **THEN** its part has an empty list of definitions, an empty list of entities, and an empty list of assets

### Requirement: An input removes an entity

The input `remove-entity` SHALL hold the ID of one entity. The store SHALL remove that entity. The store SHALL refuse the input when no entity has that ID, and when a `reference` field or a `reference-list` field of a different entity or of an asset names that entity.

#### Scenario: An entity is removed

- **WHEN** the store holds two entities and gets `remove-entity` with the ID of the first one
- **THEN** the part holds only the second entity

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-entity` with an ID that no entity has
- **THEN** the store refuses the input with a problem that names the ID

#### Scenario: An entity that a different entity refers to

- **WHEN** a reference field of the entity `list` names the entity `task`, and the store gets `remove-entity` for `task`
- **THEN** the store refuses the input with a problem that names `list`, the field, and the ID of `task`, and the part is the same object as before

#### Scenario: An entity that refers only to itself

- **WHEN** a reference field of an entity names that same entity, and the store gets `remove-entity` for it
- **THEN** the store removes the entity

#### Scenario: An entity in a list of a different entity

- **WHEN** a `reference-list` field of the entity `deck` holds the ID of `goat`, and the store gets `remove-entity` for `goat`
- **THEN** the store refuses the input with a problem that names `deck`, the field, and the ID of `goat`, and the part is the same object as before

#### Scenario: An entity after its removal from the list

- **WHEN** the store applied `remove-reference` of `goat` from the only list that names `goat`, and then gets `remove-entity` for `goat`
- **THEN** the store removes `goat`

#### Scenario: An entity that an asset refers to

- **WHEN** a reference field of a component of the asset `map` names the entity `room`, and the store gets `remove-entity` for `room`
- **THEN** the store refuses the input with a problem that names `map`, the field, and the ID of `room`, and the part is the same object as before

### Requirement: The part of the store does not change in place

Each part that the store gives SHALL be frozen, with each value in it. After an input that the store applies, the earlier part SHALL be unchanged, and an entity or an asset that the input did not change SHALL be the same object in the new part, except after `replace-model`.

#### Scenario: A reader keeps the earlier part

- **WHEN** a reader keeps the part, and then the store applies `set-field` on one of two entities
- **THEN** the earlier part still holds the earlier value, and the other entity is the same object in the two parts

#### Scenario: An input of an entity keeps the assets

- **WHEN** the store holds an asset, and applies `set-field` on an entity
- **THEN** the asset is the same object in the two parts, and the list of assets is the same object

#### Scenario: An input of an asset keeps the entities

- **WHEN** the store holds two assets, and applies `set-field` on a component of the first asset
- **THEN** the second asset and each entity are the same objects in the two parts
