## ADDED Requirements

### Requirement: The name field of an entity and of an asset

The name field of an entity or of an asset SHALL be the first field, in the order of the components and then of the fields of each component type, that has the type `string`, the label `Name` (the case and the spaces at the ends of the label are ignored), and a value that is not empty after the spaces at its ends are removed. A disabled component SHALL count. The name SHALL be the value of the name field with no spaces at its ends.

#### Scenario: A name of only spaces

- **WHEN** the `Name` field of a `Room` component holds `   `
- **THEN** the entity has the name `Room`

#### Scenario: The label of the name field

- **WHEN** a component type has a `string` field with the label `name` and a value `Hall`, and a `number` field with the label `Name`
- **THEN** the name of the entity is `Hall`

### Requirement: The name of an entity and the text of an asset

The name of an entity SHALL be its name, or else the labels of the component types of its components, in the order of the components, with a comma and a space between them, or else `No components`. The text of an asset SHALL be its label, `·`, and its short ID, for example `iron-ring · a_5f0e1d2c`. A change of a field value or of the part of the asset files SHALL change the name and the text with no reload.

#### Scenario: No name and no file

- **WHEN** an entity has only a `Door` component with no name field, and an asset has only a `Palette` component with no `bytes` field
- **THEN** the list shows the entity as `Door`, and the assets section shows the asset as `Palette`

### Requirement: The label of an asset

The label of an asset SHALL be its name, or else the stem of its first path in the part of the asset files of its store (`asset-files` for `store`, `product-asset-files` for `product`), or else the labels of the component types of its components, in their order, with a comma and a space between them, or else `Asset`. The stem SHALL be the file name of the path with no folder and no last extension, for example `iron-ring` for `assets/iron-ring.png`.

#### Scenario: An imported picture

- **WHEN** the designer imports `Gold Ring.png`, the import type has no value of a name field, and the storage subsystem writes `assets/gold-ring.png`
- **THEN** the assets section shows the new asset with the label `gold-ring`, and the select of an `asset` field shows its option `gold-ring · <short ID>`

#### Scenario: A rename of the asset file

- **WHEN** the workbench stops, a person renames `assets/gold-ring.png` of the product to `assets/bridge.png` and changes its path in `asset-files.json`, and the workbench starts again
- **THEN** the assets section shows the asset with the label `bridge`

#### Scenario: A name wins over the file

- **WHEN** a hand edit of `state.json` sets the `Name` field of the `Image` component of the asset of `assets/ring.png` to `Bright ring`
- **THEN** the assets section shows `Bright ring` for the asset, and after a hand edit that removes the value, it shows `ring` again

### Requirement: The places that show the name of an entity

The panel SHALL use the name of an entity in the entity list, in the heading of the inspector, in the items and the options of a `reference-list` field, in the options of a `reference` field, and in the owner of an option of a `component` field.

#### Scenario: Two rooms with names

- **WHEN** the product has two entities with a `Room` component whose `Name` field holds `First room` and `Second room`
- **THEN** the list shows the items `First room` and `Second room`, each with its short ID, and the inspector of the second shows the heading `Second room` and the group `Room`

### Requirement: The places that show the label or the text of an asset

The panel SHALL use the label or the text of an asset in the assets section, in the options of an `asset` field, in the items and the options of an `asset-list` field, in the candidate of an item of an `image-list` field, and in the owner of an option of a `component` field.

#### Scenario: An asset as the owner of a component

- **WHEN** an option of a `component` field is the `Sprite` component `c_9d8c7b6a` of the asset `a_5f0e1d2c` with the asset file `assets/hero.png`
- **THEN** the option is `Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c`

#### Scenario: The model Workbench

- **WHEN** the designer selects `Workbench` in the select `Model`, and the workbench model has an asset with the asset file `assets/moon.png`
- **THEN** the assets section shows the asset with the label `moon`

### Requirement: The Remove buttons and the labels of component types

The accessible name of each button `Remove` SHALL hold the same name or text as its item. The label of a component type SHALL stay in the legend of each group of the inspector, in the accessible name of each check box `Enabled` of a component, and at the start of each option of a `component` field.

#### Scenario: The Remove button of a list of references

- **WHEN** a `reference-list` field holds the ID of the room `First room`
- **THEN** its button `Remove` has the accessible name `Remove First room · <short ID>`

### Requirement: The parts that the product panel reads

The product panel SHALL read the parts `product`, `store`, `product-asset-files`, and `asset-files` only, and SHALL NOT read the parts `constructs`, `bytes`, and `product-bytes`. It SHALL read `store` and `asset-files` only for the model `Workbench` of the select `Model` and for the options of a `component` field of the workbench. It SHALL read the parts of the asset files only for the label of an asset. A part of the asset files that is missing or not valid SHALL give no path.

#### Scenario: A part of the asset files that is not valid

- **WHEN** the part `product-asset-files` is not valid, and an asset of the product has no name and only an `Image` component
- **THEN** the assets section shows the asset with the label `Image`

## MODIFIED Requirements

### Requirement: The page shows the product panel when a product is mounted

When the joined state of the link has the part `product`, the page SHALL show the product panel in the space below the pictures of the views. With no part `product`, the page SHALL NOT show it.

#### Scenario: A workbench with the sample product

- **WHEN** the workbench runs with the sample product mounted, and a web browser opens the page
- **THEN** the page shows the app bar, and below it the product panel with the select `Model` at `Product`, one entity in the list, and the assets section with `No assets yet.`

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product, and a web browser opens the page
- **THEN** the page shows the app bar and the zero state, and no product panel

### Requirement: The list shows each entity of the product

The product panel SHALL show one item for each entity of the model of the panel, in the order of the entities. Each item SHALL show the name of the entity (see "The name of an entity and the text of an asset") and the short form of its ID. The short form SHALL be the first 10 characters of the ID.

#### Scenario: The sample entity

- **WHEN** the product panel shows the sample product
- **THEN** the list has one item with the name `Counter, Color` and the short ID `e_99969ed3`

#### Scenario: A product with no entity

- **WHEN** the model of the panel has no entity
- **THEN** the list shows the zero state with the text `No entities yet.`

### Requirement: A component field has a select of the components that meet its requirement

A `component` field SHALL have a select with one option for each component that meets its requirement: of the part `product` for a field of the product, and of the parts `store` and `product` for a field of the workbench, in the groups `Workbench` and `Product`. An option SHALL give the component type label, the component short ID, and the owner: `in asset <asset text>`, or `in <entity name> · <entity short ID>`. A group with no option SHALL NOT show. A change of the select SHALL commit.

#### Scenario: Only the components that meet the requirement

- **WHEN** a field of the workbench requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, the product has a `Sprite` component of an asset with an image field and a `Caption` component with a string field `image`, and the part `product-asset-files` has no key for the asset
- **THEN** the group `Product` of the select holds the option `Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c`, and no option of `Caption`, `Counter`, or `Color`

#### Scenario: The row of a component field

- **WHEN** the selected entity has a `component` field
- **THEN** the row of the field shows a select, and the mono label `COMPONENT`

#### Scenario: An owner that is an entity

- **WHEN** a component that meets the requirement is the `Caption` component of the sample entity
- **THEN** its option is `Caption · c_1a2b3c4d in Counter, Color, Caption · e_99969ed3`

#### Scenario: A field with no value

- **WHEN** the `component` field has no value
- **THEN** the select shows the option `No value`, and the row shows `no value`

### Requirement: An asset field has a select of the assets that meet its requirement

The select of an `asset` field SHALL have one option for each asset of the model of the panel that has a component of the type `requires`, in the order of the model. With no `requires`, each asset SHALL be an option. The flag `enabled` SHALL NOT remove an option. The text of an option SHALL be the text of the asset (see "The name of an entity and the text of an asset"). A selection SHALL send one `<store>/set-field` input with the ID of the asset.

#### Scenario: A requirement

- **WHEN** the field `picture` has `requires` of the type `Image`, one asset has an `Image`, and one asset has only a `Sound`
- **THEN** the select has one option, the asset with the `Image`

#### Scenario: A selection

- **WHEN** the designer selects a second asset in the row
- **THEN** the page sends one `product/set-field` input with the ID of that asset, and a rewind to the sequence number before the input selects the first asset again

#### Scenario: A disabled asset

- **WHEN** the only asset with an `Image` has `enabled` `false`
- **THEN** the asset is an option

#### Scenario: A refused selection

- **WHEN** a different client removes the asset before the store applies the selection
- **THEN** the row shows `The value is not saved.` and the problem of the store, the value of the field does not change, and the selected option of the select is disabled and shows the short ID of the removed asset

#### Scenario: A choice after a refused selection

- **WHEN** the designer selects the first asset in the list after that refusal
- **THEN** the page sends one `product/set-field` input with the ID of that asset

#### Scenario: A value that no option has

- **WHEN** the field has a string that no asset has as its ID, or that names an asset that does not meet the requirement
- **THEN** the selected option is disabled and shows the short ID of the string, or the text of that asset, and no asset option is selected

#### Scenario: No asset

- **WHEN** no asset meets the requirement, and the field has no value
- **THEN** the select has no asset option, and the row shows `no value`

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show the assets of the model of the panel, in the order of the model, with the label of the asset, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value, `asset-list` item, and `image-list` candidate of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. The section SHALL be read only, other than the import.

#### Scenario: One asset with two uses

- **WHEN** two entities name the asset `ring` in an `asset` field, and `ring` has only an `Image` component, no name, and no key in the part of the asset files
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

### Requirement: A list of assets has the list control of assets

The list control of assets SHALL show one item for each shown ID of the value, in the order of the value, with the thumbnail of the asset, the text of the asset, and a button `Remove`. Below the items, it SHALL show a select of the assets of the model of the panel that meet `requires` and that the list does not hold, and a button `Add`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`. The flag `enabled` SHALL NOT remove an option.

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

### Requirement: A list of images shows its images and notes

The row of an `image-list` field SHALL show one item for each shown item of the value, in the order of the value. Each item SHALL show the image of its hash, the label and the short ID of its candidate (see "The label of an asset") or `no candidate`, and each note as its name and its value, in the order of the names, or `no notes`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`.

#### Scenario: Two items

- **WHEN** the selected entity has the field `images` with two items: `H1` with the candidate `first` and no notes, and `H2` with no candidate and the notes `{ "dropped": "fills 40 %", "changed": 12 }`
- **THEN** the row shows two items, the first with the image of `H1`, the label of `first` (`first`, the stem of its asset file `assets/first.png`), `·`, and the short ID of `first`, and `no notes`, and the second with the image of `H2`, `no candidate`, `changed 12`, and then `dropped fills 40 %`

#### Scenario: An empty list

- **WHEN** the field `images` holds `[]`
- **THEN** the row shows `empty list`

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes of an item gets status 404, for example for an item image that the start found no bytes for
- **THEN** the image of the item shows `not shown`, and the rest of the row works

#### Scenario: A list that a different client changes

- **WHEN** a client of the link sends `store/set-field` with a list of three items for the field `images` that the row shows
- **THEN** the row shows the three items with no reload
