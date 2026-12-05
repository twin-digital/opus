## MODIFIED Requirements

### Requirement: The tool query gives the uses of each asset

Each asset in the result of `query` SHALL have `uses`: the number of `asset` field values and of `asset-list` items of the entities and of the other assets of the target that name it.

#### Scenario: An asset that a sprite uses

- **WHEN** the target holds an asset `ring` and one entity whose `Sprite` component names `ring` in its field `image`, and a client calls `query`
- **THEN** the asset `ring` in the result has `uses: 1`

#### Scenario: An asset with no use

- **WHEN** the target holds an asset that no `asset` field names, and a client calls `query`
- **THEN** that asset in the result has `uses: 0`

#### Scenario: An asset in a list and in an asset field

- **WHEN** the target `workbench` holds the asset `first`, the `asset-list` field `outputs` of an entity names `first`, and the `asset` field `picked` of the same component names `first`, and a client calls `query`
- **THEN** the asset `first` in the result has `uses: 2`

## ADDED Requirements

### Requirement: The change tools take an asset-list field

The tools `addField` and `addComponentType` SHALL take a field of the type `asset-list`, with an optional `requires` that is the ID of a component type. `setField` SHALL take a list of asset IDs as the value of an `asset-list` field, and `addEntity`, `addAsset`, and `addComponent` SHALL take it in the values of a new component. The store checks each value.

#### Scenario: A field of candidates in the workbench

- **WHEN** a client calls `addField` for the target `workbench` with the type `asset-list` and `requires` the ID of the type `Image` of the workbench
- **THEN** the result is `ok`, and the field of the part `store` has the type `asset-list` and the same `requires`

#### Scenario: A list of two workbench assets

- **WHEN** a client calls `setField` for the target `workbench` with that field and the IDs of two assets of the workbench with an `Image` component
- **THEN** the hub applies one `store/set-field` input, and the field holds the two IDs in that order

#### Scenario: An asset of the other model

- **WHEN** a client calls `setField` for the target `workbench` with that field and the ID of an asset of the product
- **THEN** the result is an error result with the problem of the store that names the ID, and the record holds no new input

#### Scenario: A removal of an asset in a list

- **WHEN** a client calls `removeAsset` for an asset that an item of an `asset-list` field names
- **THEN** the result is an error result with the problem of the store that names the entity and the field, and the record holds no new input
