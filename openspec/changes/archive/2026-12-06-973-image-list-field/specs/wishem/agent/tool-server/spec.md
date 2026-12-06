# Spec Delta

## MODIFIED Requirements

### Requirement: The tool query gives the uses of each asset

Each asset in the result of `query` SHALL have `uses`: the number of `asset` field values, of `asset-list` items, and of `image-list` items of the entities and of the other assets of the target that name it, an `image-list` item by its `candidate`. A value of an `image-list` field SHALL NOT have the key `bytes`.

#### Scenario: An asset that a sprite uses

- **WHEN** the target holds an asset `ring` and one entity whose `Sprite` component names `ring` in its field `image`, and a client calls `query`
- **THEN** the asset `ring` in the result has `uses: 1`

#### Scenario: An asset with no use

- **WHEN** the target holds an asset that no `asset` field names, and a client calls `query`
- **THEN** that asset in the result has `uses: 0`

#### Scenario: An asset in a list and in an asset field

- **WHEN** the target `workbench` holds the asset `first`, the `asset-list` field `outputs` of an entity names `first`, and the `asset` field `picked` of the same component names `first`, and a client calls `query`
- **THEN** the asset `first` in the result has `uses: 2`

#### Scenario: Two items of one candidate

- **WHEN** the target `workbench` holds the asset `first`, two items of the `image-list` field `images` of an entity name `first` as `candidate`, and a client calls `query`
- **THEN** the asset `first` in the result has `uses: 2`, and the field `images` has its value and no key `bytes`

## ADDED Requirements

### Requirement: The change tools take an image-list field

The tools `addField` and `addComponentType` SHALL take a field of the type `image-list`. `setField` SHALL take a list of image items as the value of an `image-list` field, and `addEntity`, `addAsset`, and `addComponent` SHALL take it in the values of a new component. The schema of a value SHALL describe the item form. The store checks each value.

#### Scenario: A field of images in the workbench

- **WHEN** a client calls `addField` for the target `workbench` with the type `image-list`
- **THEN** the result is `ok`, and the field of the part `store` has the type `image-list`

#### Scenario: A list of two items

- **WHEN** a client calls `setField` for the target `workbench` with that field and two items whose images have entries in the byte index `bytes`, the first with a `candidate` of the workbench
- **THEN** the hub applies one `store/set-field` input, and the field holds the two items in that order

#### Scenario: An item with no entry

- **WHEN** a client calls `setField` with an item whose image has no entry in the byte index of the target
- **THEN** the result is an error result with the problem of the store that names the index and the hash, and the record holds no new input

#### Scenario: A removal of a candidate

- **WHEN** a client calls `removeAsset` for an asset that the `candidate` of an item names
- **THEN** the result is an error result with the problem of the store that names the entity, the field, and the index, and the record holds no new input
