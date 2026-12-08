## MODIFIED Requirements

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show the assets of the model of the panel, in the order of the model, with the labels of its components, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value, `asset-list` item, and `image-list` candidate of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. The section SHALL be read only, other than the import.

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

### Requirement: The assets section shows its last assets

When the model of the panel holds more than `LIST_LIMIT` (8) assets, the assets section SHALL show the last 8 assets in the order of the model. A line above the items SHALL show the text `<shown> of <count> shown` and the button `Show all <count>`. With 8 assets or fewer, the section SHALL show each asset and no such line. The header SHALL show the number of all assets of the model.

#### Scenario: Twenty-three assets

- **WHEN** the workbench model holds 23 assets, and the designer selects `Workbench`
- **THEN** the section shows the assets 16 to 23, the header number `23`, the text `8 of 23 shown`, and the button `Show all 23`

#### Scenario: Eight assets

- **WHEN** the model of the panel holds 8 assets
- **THEN** the section shows the 8 items, and no count text and no button `Show all`

#### Scenario: Nine assets

- **WHEN** the model of the panel holds 9 assets
- **THEN** the section shows the assets 2 to 9, the text `8 of 9 shown`, and the button `Show all 9`

#### Scenario: A new asset of a long model

- **WHEN** the section shows the last 8 of 23 assets, and a client of the link sends `store/add-asset` for a new asset
- **THEN** the section shows the new asset last, the first of the 8 earlier shown assets goes out of view, and the text is `8 of 24 shown`, with no reload

### Requirement: The assets section shows all assets on request

The button `Show all <count>` of the assets section SHALL show each asset of the model, the text `<count> of <count> shown`, and the button `Show the last 8`. The button `Show the last 8` SHALL show the last 8 assets again. The button SHALL change no value and send no input. It SHALL work when the panel has no input port.

#### Scenario: Show all and back

- **WHEN** the section shows the last 8 of 23 assets, and the designer activates `Show all 23`, and then `Show the last 8`
- **THEN** the section first shows the 23 items and `23 of 23 shown`, then the items 16 to 23 and `8 of 23 shown`, and the hub records no input

### Requirement: The assets section keeps its state while the assets change

The assets section SHALL keep the state "all shown" or "last 8 shown" while the assets of the model change and the model holds more than 8 assets. The section SHALL return to "last 8 shown" when the model holds 8 assets or fewer, and when the designer changes the select `Model`. The counts of the text and the button SHALL follow the model.

#### Scenario: A new asset while all assets show

- **WHEN** the section shows all 23 assets, and a client of the link sends `store/add-asset`
- **THEN** the section shows the 24 items, `24 of 24 shown`, and `Show the last 8`, with no reload

#### Scenario: A rewind to a short model

- **WHEN** the section shows all 24 assets, and a client of the link sends `hub/rewind` to the sequence number before the first `add-asset` that made the model long, and the earlier model has 3 assets
- **THEN** the section shows the 3 items, and no count text and no button `Show all`

#### Scenario: A change of the select Model

- **WHEN** the section shows all 23 assets of the workbench model, and the designer selects `Product` and then `Workbench` again
- **THEN** the section shows the last 8 assets and `Show all 23`

### Requirement: The focus when the button of the assets section goes away

When the button of the long list of the assets section goes away while it has the focus, the focus SHALL go to the first enabled button of the section. When the section has no enabled button, the focus SHALL go to the asset list.

#### Scenario: A rewind while the button has the focus

- **WHEN** the button `Show the last 8 assets` has the focus, the button `Import PNG` is enabled, and a client of the link sends `hub/rewind` to a state with 3 assets
- **THEN** the section shows the 3 items and no button of a long list, and the focus is on the button `Import PNG`
