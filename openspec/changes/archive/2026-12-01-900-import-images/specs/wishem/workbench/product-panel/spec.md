## REMOVED Requirements

### Requirement: A bytes field and an asset field have a text field

**Reason**: An `asset` field has a select. The requirement "A bytes field has a text field" holds the rule of a `bytes` field, and "An asset field has a select of the assets that meet its requirement" holds the rule of an `asset` field.

**Migration**: Select the asset in the row. The value of the field does not change.

## MODIFIED Requirements

### Requirement: The page shows the product panel when a product is mounted

When the joined state of the link has the part `product`, the page SHALL show the product panel in the space below the pictures of the views. With no part `product`, the page SHALL NOT show it. The product panel SHALL read the parts `product` and `store` only, and SHALL NOT read the parts `constructs`, `bytes`, and `product-bytes`. It SHALL read `store` only for the model `Workbench` of the select `Model` and for the options of a `component` field of the workbench.

#### Scenario: A workbench with the sample product

- **WHEN** the workbench runs with the sample product mounted, and a web browser opens the page
- **THEN** the page shows the app bar, and below it the product panel with the select `Model` at `Product`, one entity in the list, and the assets section with `No assets yet.`

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product, and a web browser opens the page
- **THEN** the page shows the app bar and the zero state, and no product panel

### Requirement: Each field type has its control

A row SHALL show a control for the type of its field. A `string` field SHALL have a text field, and a `number` field one with the number in decimal form. A `boolean` field SHALL have a check box. A `reference` field SHALL have a select of the entities of the model of the panel, with the name and the short ID of each. A `reference-list` field SHALL have the list control. A `component` field SHALL have a select of the components, and an `asset` field one of the assets, that meet its requirement.

#### Scenario: A reference field

- **WHEN** the selected entity has a `reference` field, and the product has two entities
- **THEN** the row of the field shows a select with two options, and the option of the entity that the field names is selected

#### Scenario: A reference-list field

- **WHEN** the selected entity has a `reference-list` field that holds the IDs of `goat` and `owl`
- **THEN** the row of the field shows the list control with two items, `goat` first

#### Scenario: A component field

- **WHEN** the selected entity has a `component` field
- **THEN** the row of the field shows a select of the components that meet the requirement of the field

#### Scenario: An asset field

- **WHEN** the selected entity has an `asset` field, and the model has two assets that meet its requirement
- **THEN** the row of the field shows a select of the assets that meet the requirement of the field, with two options, and the option of the asset that the field names is selected

### Requirement: The select Model selects the model of the panel

The product panel SHALL show the select `Model` above the entity list, with the options `Product` and `Workbench`. The first value SHALL be `Product`. With `Product`, the list, the inspector, and the assets section SHALL show the part `product`. With `Workbench`, they SHALL show the part `store`. A change of the select SHALL clear the selection of the entity.

#### Scenario: The workbench model

- **WHEN** the designer selects `Workbench` in the select `Model`
- **THEN** the list shows each entity of the part `store`, and the inspector shows the zero state

#### Scenario: Back to the product

- **WHEN** an entity of the workbench is selected, and the designer selects `Product`
- **THEN** the list shows the entities of the part `product`, and no entity is selected

#### Scenario: The assets of the workbench model

- **WHEN** the workbench model has no asset, the product has one asset, and the designer selects `Workbench`
- **THEN** the assets section shows `No assets yet.`, and after a change back to `Product` it shows the asset of the product

### Requirement: A change of the workbench model goes to the store store

With the model `Workbench`, each change of the panel, other than an import of a file, SHALL send the input of the same operation to the store `store`: `store/set-field`, `store/clear-field`, `store/add-reference`, `store/remove-reference`, `store/set-entity-enabled`, or `store/set-component-enabled`. The hub SHALL record the input with the source of the input subsystem of the page, and a rewind of the workbench construct to the sequence number before it SHALL restore the value.

#### Scenario: A commit in the workbench model

- **WHEN** the model is `Workbench`, and the designer commits a new value in a row
- **THEN** the page sends one `store/set-field` input, and no `product/set-field` input

#### Scenario: An undo of a change of the workbench model

- **WHEN** the designer changes a `component` field of the workbench from `C1` to `C2`, and the workbench construct rewinds to the sequence number before that input
- **THEN** the row shows `C1` again

#### Scenario: An undo of a clear of the workbench model

- **WHEN** the designer clears a `component` field of the workbench that holds `C1`, and the workbench construct rewinds to the sequence number before that input
- **THEN** the row shows `C1` again, and the `state.json` of the workbench model folder holds `C1`

## ADDED Requirements

### Requirement: A bytes field has a text field

A row of a `bytes` field SHALL have the text field of a `string` field. A commit SHALL send the text as a string in one `<store>/set-field` input. The store checks the value.

#### Scenario: A bytes field

- **WHEN** the selected entity has a `bytes` field, and the designer commits `sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`
- **THEN** the hub applies one `product/set-field` input with that string

#### Scenario: A text that is not a hash

- **WHEN** the designer commits `ring.png` in the row of a `bytes` field
- **THEN** the page sends one `product/set-field` input with that text, the store refuses it, and the row shows `The value is not saved.` and the problem of the store

### Requirement: An asset field has a select of the assets that meet its requirement

The select of an `asset` field SHALL have one option for each asset of the model of the panel that has a component of the type `requires`, in the order of the model. With no `requires`, each asset SHALL be an option. The flag `enabled` SHALL NOT remove an option. The text of an option SHALL be the labels of the components of the asset, `·`, and the short ID of the asset. A selection SHALL send one `<store>/set-field` input with the ID of the asset.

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

The product panel SHALL show an assets section below the entity list. The section SHALL show each asset of the model of the panel, in the order of the model, with the labels of its components, its short ID, a thumbnail, and its number of uses. The number of uses SHALL be the number of `asset` values in the components of the entities and of the assets of that model that name the asset. A disabled asset SHALL have the badge `Disabled`. The section SHALL be read only, other than the import.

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

### Requirement: A thumbnail shows the image of an asset

The thumbnail of an asset SHALL show the bytes of its first `bytes` value whose field accepts an image media type, in the order of the components and of the fields of each definition. An image media type is an item of `accept` that is `*/*` or starts with `image/`. The page SHALL load the bytes only as an image, from `bytesUrl(hash)`. An asset with no such value SHALL show `no image`. A load that fails SHALL show `not shown`, and a new link SHALL load the image again.

#### Scenario: A hand edit of the file

- **WHEN** the panel shows the thumbnail of `H1`, 2 by 2 pixels, and a person saves an image of 3 by 1 pixels in the asset file
- **THEN** the thumbnail shows the image of `H2`, 3 by 1 pixels, with no reload

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes gets status 404
- **THEN** the thumbnail shows `not shown`, and the rest of the panel works

#### Scenario: An asset with only a sound

- **WHEN** the only `bytes` value of the asset is in a field that accepts `audio/*`
- **THEN** the thumbnail shows `no image`, and the page requests no bytes for it

#### Scenario: An SVG with a script

- **WHEN** the bytes are an SVG that holds a script
- **THEN** the thumbnail shows the picture, and the script does not run

#### Scenario: A new link

- **WHEN** the load of a thumbnail failed while the workbench was down, and the page opens a new link
- **THEN** the page requests the image again and shows it
