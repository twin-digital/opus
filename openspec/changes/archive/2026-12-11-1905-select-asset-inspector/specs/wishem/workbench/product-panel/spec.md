## MODIFIED Requirements

### Requirement: The inspector shows the selected entity

When no entity and no asset is selected, the inspector SHALL show the zero state with the text `Select an entity or an asset to change it.`. When an entity is selected, the inspector SHALL show its name and its full ID, and one group for each of its components, in the order of the components. Each group SHALL show the label of the component type and one row for each field of the component type, in the order of the fields, also for a field with no value.

#### Scenario: The sample entity is selected

- **WHEN** the designer selects the item `Counter, Color`
- **THEN** the inspector shows the group `Counter` with the row `count` and the value `0`, and then the group `Color` with the row `color` and the value `#1d4ed8`

#### Scenario: A field with no value

- **WHEN** the component of the selected entity has no value for a field of its component type
- **THEN** the row of that field shows an empty control and the text `no value`

#### Scenario: No selection

- **WHEN** the product panel shows a model, and the designer has selected no entity and no asset
- **THEN** the inspector shows the zero state `Select an entity or an asset to change it.`

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show the assets of the model of the panel, in the order of the model, with the label of the asset, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value, `asset-list` item, and `image-list` candidate of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. An item SHALL select its asset. Only the import SHALL change a value.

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

- **WHEN** the workbench model has two assets with an `Image` component, a client of the link sends `store/add-asset` for a third one, and the designer selects `Workbench (tools)`
- **THEN** the section shows three items with a thumbnail each, in the order of the part `store`, with no reload

#### Scenario: A candidate of two items

- **WHEN** two items of the `images` of one entity name `first` as `candidate`, and an `asset-list` field of a different entity names `first`
- **THEN** the item of `first` in the assets section shows `3 uses`

#### Scenario: The import of hero.png

- **WHEN** the designer imports the file `hero.png` into a product whose import type has no value of a name field
- **THEN** the section shows a new item with the label `hero`

### Requirement: The parts that the product panel reads

The product panel SHALL read the parts `product`, `store`, `product-asset-files`, `asset-files`, `product-bytes`, and `bytes` only, and SHALL NOT read the part `constructs`. It SHALL read `store`, `asset-files`, and `bytes` only for the model `Workbench (tools)` and for the options of a `component` field of the workbench. It SHALL read the parts of the asset files only for the label of an asset. A part of the asset files that is missing or not valid SHALL give no path.

#### Scenario: A part of the asset files that is not valid

- **WHEN** the part `product-asset-files` is not valid, and an asset of the product has no name and only an `Image` component
- **THEN** the assets section shows the asset with the label `Image`

#### Scenario: A late entry of the byte index

- **WHEN** the selected asset of the product has an image hash with no entry in `product-bytes`, and a client of the link sends `product-bytes/add` for that hash with `image/png`, width 2, and height 2
- **THEN** the header shows `image/png` and `2 × 2 px` with no reload

## ADDED Requirements

### Requirement: A click on an asset selects it

A click on an item of the assets section, or Enter or Space while the item has the focus, SHALL select its asset. The item of the selected asset SHALL be marked as selected. A second selection of the same asset SHALL keep it selected. A selection SHALL send no input.

#### Scenario: A click on the row

- **WHEN** the designer clicks the item `ring` of the assets section
- **THEN** the item `ring` is marked as selected, the inspector shows the asset `ring`, and the hub records no input

#### Scenario: Enter on the row

- **WHEN** the item `ring` has the focus, and the designer presses Enter
- **THEN** the item `ring` is marked as selected, and the focus stays on it

### Requirement: One selection in the product panel

The product panel SHALL hold at most one selection: one entity or one asset of the model of the panel. A selection of an asset SHALL clear the selection of the entity, and a selection of an entity SHALL clear the selection of the asset. A change of the select `Model` SHALL clear the selection of an asset. The selection of a wish SHALL hold no item while an asset is selected.

#### Scenario: From an entity to an asset

- **WHEN** the entity `First room` is selected, and the designer selects the asset `ring`
- **THEN** no item of the entity list has `aria-current`, the item `ring` is marked as selected, and the inspector shows `ring`

#### Scenario: From an asset to an entity

- **WHEN** the asset `ring` is selected, and the designer selects the entity `First room`
- **THEN** no item of the assets section is marked as selected, and the inspector shows `First room`

#### Scenario: A wish while an asset is selected

- **WHEN** the asset `ring` is selected, and the designer sends a wish from the wish box
- **THEN** the selection of the wish is empty

#### Scenario: A change of the select Model

- **WHEN** an asset of the product is selected, and the designer selects `Workbench (tools)`
- **THEN** no asset is selected, and the inspector shows the zero state

### Requirement: The selection of an asset follows the model

The selection SHALL stay on the same asset ID while that asset exists in the model of the panel, also when the asset is not in the shown items of a long list. When the selected asset is removed (by a different client, a hand edit, or a rewind), the panel SHALL clear the selection. When the focus was in the inspector at that time, the focus SHALL go to the asset list.

#### Scenario: A different client removes the selected asset

- **WHEN** the asset `ring` is selected, the focus is on a field row of the inspector, and a different client sends `product/remove-asset` for `ring`
- **THEN** the inspector shows the zero state, and the focus is in the assets section

#### Scenario: A long list

- **WHEN** the section shows the last 8 of 23 assets, the 23rd asset is selected, and a client of the link sends `store/add-asset` for 8 new assets
- **THEN** the 23rd asset is not a shown item, and the inspector still shows it

### Requirement: The inspector shows the selected asset

When an asset is selected, the inspector SHALL show the label of the asset as a heading, its full ID, the header of the asset, the check box `Enabled` of the asset, and one group for each component of the asset, with the same legend, check box `Enabled`, and field rows as a group of an entity. It SHALL show no callout `Script error` and no callout `Script waits`.

#### Scenario: The imported hero

- **WHEN** the designer imports `hero.png` into the product, and clicks the item `hero`
- **THEN** the inspector shows the heading `hero`, the full ID of the asset, the header, and the group of its image component with the row of its `bytes` field and the hash of `hero.png`

#### Scenario: The label of a type

- **WHEN** an asset is selected, and the designer presses the label of the component type of one of its groups
- **THEN** the component type panel opens for that type, as for a group of an entity

### Requirement: The header of the asset inspector

The header SHALL show the picture of the asset at 128 pixels, and the rows `Media type`, `Size`, and `Uses`. The picture SHALL be the image of the thumbnail of the asset (see "A thumbnail shows the image of an asset"). `Media type` SHALL be the media type of the entry of that hash in the byte index of the store of the panel, and `Size` SHALL be `<width> × <height> px` of that entry. `Uses` SHALL be the number of uses of the asset, as in the assets section.

#### Scenario: An imported PNG

- **WHEN** the selected asset has the image of `hero.png`, 2 by 2 pixels, and no use
- **THEN** the header shows `image/png`, `2 × 2 px`, and `0 uses`

#### Scenario: An asset of the workbench with one use

- **WHEN** the designer selects `Workbench (tools)` and then the asset `a_1fffffff`, which an `asset-list` item of one entity names
- **THEN** the header shows `image/png`, `2 × 2 px`, and `1 use`

#### Scenario: An asset with no image

- **WHEN** the selected asset has no `bytes` value in a field that accepts an image
- **THEN** the picture shows `no image`, and the rows `Media type` and `Size` show `none`

#### Scenario: A hash with no entry

- **WHEN** the byte index of the store has no entry for the hash of the picture, or the entry has no width
- **THEN** the row `Media type` shows the media type of the entry or `unknown`, and the row `Size` shows `unknown`

#### Scenario: A new picture

- **WHEN** the asset `hero` is selected, and a person saves an image of 3 by 1 pixels in its asset file
- **THEN** the picture, `Size` (`3 × 1 px`), and the hash in the field row change with no reload

### Requirement: The header reads one entry of the byte index

The panel SHALL read the parts `product-bytes` and `bytes` only for the header of the asset inspector, and only the entry of the hash of its picture. A change of a different entry SHALL NOT change the header.

#### Scenario: A different entry

- **WHEN** the header shows `image/png` and `2 × 2 px`, and a client of the link sends `product-bytes/add` for a different hash
- **THEN** the header shows the same values

### Requirement: A change in the inspector of an asset

A field row of a group of an asset SHALL send the same input as a row of an entity, to the store of the model of the panel (`product` or `store`). The check box `Enabled` of the asset SHALL have the accessible name `Asset enabled` and SHALL send one `<store>/set-asset-enabled` input with the ID of the asset and the new flag. Its states SHALL be the states of the check box `Enabled` of an entity.

#### Scenario: A change of the flag

- **WHEN** the asset `ring` of the product is selected, and the designer clears the check box `Asset enabled`
- **THEN** the hub records one `product/set-asset-enabled` input with the ID of `ring` and `enabled` `false`, and the item `ring` shows the badge `Disabled`

#### Scenario: A change of a field of the workbench

- **WHEN** the designer selects `Workbench (tools)`, selects an asset, types a new hash in its `bytes` field, and presses Enter
- **THEN** the hub records one `store/set-field` input with the ID of the component of that asset

#### Scenario: No input port

- **WHEN** the panel has no input port
- **THEN** the check box `Asset enabled` and each control of the groups of the asset are disabled
