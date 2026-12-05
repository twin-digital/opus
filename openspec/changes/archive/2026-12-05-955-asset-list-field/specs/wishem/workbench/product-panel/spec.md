## MODIFIED Requirements

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show each asset of the model of the panel, in the order of the model, with the labels of its components, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value and each `asset-list` item of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. The section SHALL be read only, other than the import.

#### Scenario: One asset with two uses

- **WHEN** two entities name the asset `ring` in an `asset` field
- **THEN** the section shows one item with `Image`, the short ID of `ring`, its thumbnail, and `2 uses`

#### Scenario: An asset that an asset names

- **WHEN** one component of an asset names `ring`, and no entity does
- **THEN** the item of `ring` shows `1 use`

#### Scenario: No use

- **WHEN** no value names `ring`
- **THEN** the item of `ring` shows `0 uses`

#### Scenario: No asset

- **WHEN** the model of the panel has no asset
- **THEN** the section shows `No assets yet.`

#### Scenario: A different client adds an asset

- **WHEN** a different client sends `product/add-asset`
- **THEN** the section shows the new asset with no reload

#### Scenario: An asset in a list

- **WHEN** an `asset-list` field of one entity names `ring`, and an `asset` field of a different entity names `ring`
- **THEN** the item of `ring` shows `2 uses`

#### Scenario: The assets of the workbench with their images

- **WHEN** the workbench model has two assets with an `Image` component, a client of the link sends `store/add-asset` for a third one, and the designer selects `Workbench`
- **THEN** the section shows three items with a thumbnail each, in the order of the part `store`, with no reload

## ADDED Requirements

### Requirement: A list of assets has the list control of assets

The list control of assets SHALL show one item for each ID of the value, in the order of the value, with the thumbnail of the asset, the labels of its components, its short ID, and a button `Remove`. Below the items, it SHALL show a select of the assets of the model of the panel that meet `requires` and that the list does not hold, and a button `Add`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`. The flag `enabled` SHALL NOT remove an option.

#### Scenario: An asset-list field

- **WHEN** the selected entity has an `asset-list` field that holds the IDs of the assets `first` and `second`
- **THEN** the row of the field shows the list control of assets with two items, `first` first

#### Scenario: Two candidates and one more image

- **WHEN** the field `outputs` requires `Image` and holds `first` and `second`, and the model also has the asset `third` with an `Image` and the asset `tune` with only a `Sound`
- **THEN** the row shows the items `first` and `second`, each with a thumbnail and a button `Remove`, and a select whose only option is `third`

#### Scenario: The list holds each asset that meets the requirement

- **WHEN** the list holds each asset of the model that meets `requires`
- **THEN** the select and the button `Add` are disabled

#### Scenario: An item whose asset has no image

- **WHEN** an item names an asset with no `bytes` field that accepts an image
- **THEN** the thumbnail of the item shows `no image`

### Requirement: A change of a list of assets sends one list input

The button `Add` of the list control of assets SHALL send one `<store>/add-reference` input with the ID of the component, the field, and the ID of the selected asset. The button `Remove` of an item SHALL send one `<store>/remove-reference` input with the ID of that asset. The row SHALL show the state of the change by the requirement "A row shows the state of its change".

#### Scenario: A candidate is added in the workbench model

- **WHEN** the select `Model` is `Workbench`, and the designer selects `third` in the row `outputs` and activates `Add`
- **THEN** the hub applies one `store/add-reference` input with the ID of `third`, its source is `page-<hex>-input`, the row shows three items with `third` last, and the `state.json` of the model folder of the workbench holds the three IDs in that order

#### Scenario: An add that the store refuses

- **WHEN** a different client removes the asset `third` before the store applies the `Add` of `third`
- **THEN** the row shows `The value is not saved.` and the problem of the store, and the list does not change

### Requirement: A rewind of the workbench restores a list of assets

A rewind of the workbench construct to the sequence number before a list input SHALL restore the list in the row and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a removal from the list

- **WHEN** the designer removes `first` from the list, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the row shows `first` again at the first position, and the `state.json` of the model folder of the panel holds the ID of `first`
