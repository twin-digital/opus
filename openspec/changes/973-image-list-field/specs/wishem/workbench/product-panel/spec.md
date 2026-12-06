# Spec Delta

## MODIFIED Requirements

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show each asset of the model of the panel, in the order of the model, with the labels of its components, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value, `asset-list` item, and `image-list` candidate of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. The section SHALL be read only, other than the import.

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

#### Scenario: A candidate of two items

- **WHEN** two items of the `images` of one entity name `first` as `candidate`, and an `asset-list` field of a different entity names `first`
- **THEN** the item of `first` in the assets section shows `3 uses`

## ADDED Requirements

### Requirement: A list of images shows its images and notes

The row of an `image-list` field SHALL show one item for each item of the value, in the order of the value. Each item SHALL show the image of its hash, the labels and the short ID of its candidate or `no candidate`, and each note as its name and its value, in the order of the names, or `no notes`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`.

#### Scenario: Two items

- **WHEN** the selected entity has the field `images` with two items: `H1` with the candidate `first` and no notes, and `H2` with no candidate and the notes `{ "dropped": "fills 40 %", "changed": 12 }`
- **THEN** the row shows two items, the first with the image of `H1`, `Image · ` and the short ID of `first`, and `no notes`, and the second with the image of `H2`, `no candidate`, `changed 12`, and then `dropped fills 40 %`

#### Scenario: An empty list

- **WHEN** the field `images` holds `[]`
- **THEN** the row shows `empty list`

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes of an item gets status 404, for example for an item image that the start found no bytes for
- **THEN** the image of the item shows `not shown`, and the rest of the row works

#### Scenario: A list that a different client changes

- **WHEN** a client of the link sends `store/set-field` with a list of three items for the field `images` that the row shows
- **THEN** the row shows the three items with no reload

### Requirement: The row of a list of images clears the list and changes no item

The row of an `image-list` field SHALL have no control that adds, removes, or changes an item. Its button `Clear` SHALL send one `<store>/clear-field` input, and SHALL show the state of the clear by the requirement "A row shows the state of a clear".

#### Scenario: A clear

- **WHEN** the field `images` holds two items, and the designer activates `Clear`
- **THEN** the hub applies one `store/clear-field` input, its source is `page-<hex>-input`, and the row shows `no value`

#### Scenario: The controls of an item

- **WHEN** the row shows two items
- **THEN** no item holds a button, a select, or a text field

### Requirement: A rewind of the workbench restores a list of images

A rewind of the workbench construct to the sequence number before a `set-field` of an `image-list` field SHALL restore the list in the row and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a replacement

- **WHEN** the row shows `[A, B]`, a client sends `store/set-field` with `[C]`, and then `hub/rewind` with the sequence number before that input
- **THEN** the row shows `A` and `B` again with no reload, and `state.json` holds the two items
