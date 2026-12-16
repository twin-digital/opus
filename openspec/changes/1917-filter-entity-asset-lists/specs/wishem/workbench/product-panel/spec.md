# Spec Delta

## ADDED Requirements

### Requirement: The product panel has a filter box for each list

The product panel SHALL have a filter box for each list, built from `TextInput` (type `search`) and `Button` (variant `quiet`) of the catalog, with no new token. The box SHALL have an accessible name and the same placeholder, the button `Clear filter` while it has text, and a status region that only a screen reader reads.

#### Scenario: The parts of the box

- **WHEN** the filter box has the name `Filter entities` and the text `coin`
- **THEN** it has a `searchbox` with the name `Filter entities`, a button `Clear filter`, and one element with the role `status` that does not show

#### Scenario: An empty box

- **WHEN** the filter box has no text
- **THEN** it shows no button `Clear filter`

### Requirement: The entity list has a filter box

When the model of the panel has one or more entities, the header of the entity list SHALL show a search box with the name `Filter entities`, below the title row. A row SHALL show when the trimmed text of the box is empty, or is in its name, in the label of one of its component types, or in its ID. Upper case and lower case SHALL be equal. The filter SHALL change no value and send no input.

#### Scenario: Three of thirty entities match

- **WHEN** the model has 30 entities, 3 of them have `coin` in the name or in the label of a component type, and the person types `coin` in `Filter entities`
- **THEN** the list shows only those 3 rows, in the order of the model, and the header count is `3 of 30`

#### Scenario: Upper case and lower case are equal

- **WHEN** an entity has the name `Gold Coin`, and the person types `COIN`
- **THEN** the list shows the row `Gold Coin`

#### Scenario: A match on the ID

- **WHEN** the person types the first 6 characters of the ID of one entity
- **THEN** the list shows the row of that entity

#### Scenario: A product with no entity

- **WHEN** the model of the panel has no entity
- **THEN** the list shows the zero state `No entities yet.` and no filter box

### Requirement: The asset list has a filter box

When the model of the panel has one or more assets, the header of the assets section SHALL show a search box with the name `Filter assets`. A row SHALL show when the trimmed text is empty, or is in its label, in the label of one of its component types, in its ID, or in the file name of one of its paths. Upper case and lower case SHALL be equal.

#### Scenario: A match on the file name

- **WHEN** an asset has the name `Ring` and the path `assets/iron-ring.png`, and the person types `iron-ring.PNG`
- **THEN** the section shows the row `Ring`

#### Scenario: No asset

- **WHEN** the model of the panel has no asset
- **THEN** the section shows the zero state `No assets yet.` and no filter box

### Requirement: The filter shows its count

While the trimmed text of a filter box is not empty, the header count of its list SHALL be `<shown> of <total>`, and a status region SHALL hold the text `<shown> of <total> entities shown` or `<shown> of <total> assets shown`, so that a screen reader reads it after each change. With an empty text, the header count SHALL be the total, and the status region SHALL be empty.

#### Scenario: The count after a change of the text

- **WHEN** the model has 30 entities, and the person types `coin`, which 3 entities match
- **THEN** the header count is `3 of 30`, and the status region has the text `3 of 30 entities shown`

#### Scenario: The count follows the model

- **WHEN** the filter `coin` shows 3 of 30 entities, and a client of the link adds an entity with the name `Coin 4`
- **THEN** the list shows 4 rows and the count `4 of 31`, with no reload

### Requirement: The filter has a message when no row matches

While the trimmed text of a filter box is not empty and no row of its list matches, the list SHALL show the text `No entity matches the filter.` or `No asset matches the filter.` in place of the rows.

#### Scenario: No match

- **WHEN** the person types `zzz` in `Filter entities`, and no entity matches
- **THEN** the list shows `No entity matches the filter.`, the count `0 of 30`, and no row

### Requirement: The filter text clears

While a filter box has text, the button `Clear filter` SHALL show next to it. The button and the key Escape in the box SHALL clear the text and keep the focus in the box. Escape in an empty box SHALL do nothing. A change of the select `Model` SHALL clear the text of both boxes.

#### Scenario: The button Clear filter

- **WHEN** the filter `coin` shows 3 of 30 entities, and the person activates `Clear filter`
- **THEN** the list shows the 30 rows, the count `30`, the box is empty and has the focus, and the button `Clear filter` does not show

#### Scenario: Escape in the box

- **WHEN** the box `Filter assets` has the text `ring`, and the person presses Escape in it
- **THEN** the box is empty, and the section shows each asset as with no filter

### Requirement: The filter keeps the selected entity

When the filter hides the row of the selected entity, the selection SHALL stay on that entity, and the inspector SHALL keep showing it. When a change of the text shows the row again, the row SHALL show as selected.

#### Scenario: The filter hides the selected entity

- **WHEN** the person selected the entity `Player`, and types `coin`, which `Player` does not match
- **THEN** the list does not show `Player`, and the inspector still shows `Player`

### Requirement: A filter of the assets shows each matched asset

While the trimmed text of `Filter assets` is not empty, the assets section SHALL show each matched asset, and SHALL NOT show the line of a long list. When the text is clear again, the section SHALL show the state "all shown" or "last 8 shown" that it had before the filter.

#### Scenario: A filter of a long model

- **WHEN** the section shows the last 8 of 23 assets, 10 of the 23 assets match `tile`, and the person types `tile`
- **THEN** the section shows the 10 matched assets, the count `10 of 23`, and no text `8 of 23 shown`

#### Scenario: The filter is cleared

- **WHEN** the person clears the text `tile`
- **THEN** the section shows the last 8 assets, `8 of 23 shown`, and `Show all 23`

#### Scenario: The filter keeps Show all

- **WHEN** the section shows all 23 assets, and the person types `tile` and clears it
- **THEN** the section shows the 23 items, `23 of 23 shown`, and `Show the last 8`

### Requirement: Ctrl+F in the product panel goes to the entity filter

When the focus is in the product panel and the filter box of the entity list shows, the key Ctrl+F (Cmd+F on macOS) SHALL put the focus in that box and select its text, in place of the find of the browser. With no filter box, the key SHALL do what the browser does.

#### Scenario: Ctrl+F from the inspector

- **WHEN** the focus is on a field of the inspector, and the person presses Ctrl+F
- **THEN** the focus is in `Filter entities`, and the page prevents the default action of the key

## MODIFIED Requirements

### Requirement: The list shows each entity of the product

While the trimmed text of the box `Filter entities` is empty, the product panel SHALL show one item for each entity of the model of the panel, in the order of the entities. While the box has text, the list SHALL show only the matched entities (see "The entity list has a filter box"). Each item SHALL show the name of the entity (see "The name of an entity and the text of an asset") and the short form of its ID. The short form SHALL be the first 10 characters of the ID.

#### Scenario: The sample entity

- **WHEN** the product panel shows the sample product
- **THEN** the list has one item with the name `Counter, Color` and the short ID `e_99969ed3`

#### Scenario: A product with no entity

- **WHEN** the model of the panel has no entity
- **THEN** the list shows the zero state with the text `No entities yet.`

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show the matched assets of the model of the panel, in the order of the model, with the label of the asset, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value, `asset-list` item, and `image-list` candidate of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. An item SHALL select its asset. Only the import SHALL change a value.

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

### Requirement: The assets section shows its last assets

When the model of the panel holds more than `LIST_LIMIT` (8) assets and `Filter assets` is empty, the assets section SHALL show the last 8 assets in the order of the model. A line above the items SHALL show the text `<shown> of <count> shown` and the button `Show all <count>`. With 8 assets or fewer, the section SHALL show each asset and no such line. With an empty filter, the header SHALL show the number of all assets of the model.

#### Scenario: Twenty-three assets

- **WHEN** the workbench model holds 23 assets, and the designer selects `Workbench (tools)`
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
