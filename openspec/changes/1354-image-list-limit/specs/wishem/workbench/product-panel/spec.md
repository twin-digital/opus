## MODIFIED Requirements

### Requirement: A list of assets has the list control of assets

The list control of assets SHALL show one item for each shown ID of the value, in the order of the value, with the thumbnail of the asset, the labels of its components, its short ID, and a button `Remove`. Below the items, it SHALL show a select of the assets of the model of the panel that meet `requires` and that the list does not hold, and a button `Add`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`. The flag `enabled` SHALL NOT remove an option.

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

The row of an `image-list` field SHALL show one item for each shown item of the value, in the order of the value. Each item SHALL show the image of its hash, the labels and the short ID of its candidate or `no candidate`, and each note as its name and its value, in the order of the names, or `no notes`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`.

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

## ADDED Requirements

### Requirement: A long list shows its last items

The row of an `image-list` field and the list control of assets SHALL show at most the last `LIST_LIMIT` (8) items of the value, in the order of the value. Above the limit, a line above the items SHALL show the text `<shown> of <count> shown` and the button `Show all <count>`. A list of 8 items or fewer SHALL show each item and no such line. The list of images SHALL number each item by its position in the whole value.

#### Scenario: Twenty images

- **WHEN** the field `images` holds 20 items
- **THEN** the row shows the items 13 to 20 with the numbers 13 to 20, the text `8 of 20 shown`, and the button `Show all 20`

#### Scenario: Eight assets

- **WHEN** the field `outputs` holds 8 IDs
- **THEN** the list control shows the 8 items, and no count text and no button `Show all`

#### Scenario: Nine assets

- **WHEN** the field `outputs` holds 9 IDs
- **THEN** the list control shows the items 2 to 9, the text `8 of 9 shown`, and the button `Show all 9`

### Requirement: A long list shows all items on request

The button `Show all <count>` SHALL show each item of the value, the text `<count> of <count> shown`, and the button `Show the last 8`. The button `Show the last 8` SHALL show the last 8 items again. The button SHALL change no value and send no input. It SHALL work when the row has no change function and while a change is saving.

#### Scenario: Show all and back

- **WHEN** the row of `images` holds 20 items, and the designer activates `Show all 20`, and then `Show the last 8`
- **THEN** the row first shows the 20 items and `20 of 20 shown`, then the items 13 to 20 and `8 of 20 shown`, and the hub records no input

### Requirement: A long list keeps its state while its value changes

The row SHALL keep the state "all shown" or "last 8 shown" while the value changes and holds more than 8 items. The row SHALL return to "last 8 shown" when the value holds 8 items or fewer, and when the inspector shows a different entity. The counts of the text and the button SHALL follow the value.

#### Scenario: A new item while all items show

- **WHEN** the row of `images` shows all 20 items, and a client of the link sends `store/set-field` with 21 items
- **THEN** the row shows the 21 items, `21 of 21 shown`, and `Show the last 8`, with no reload

#### Scenario: A rewind to a short list

- **WHEN** the row of `images` shows all 20 items, and a client of the link sends `hub/rewind` to the sequence number before the `set-field` that gave the 20 items, and the earlier value has 2 items
- **THEN** the row shows the 2 items, and no count text and no button `Show all`

### Requirement: A remove in a long list keeps the focus on the next item

In the list control of assets, after an accepted `Remove` of an item, the focus SHALL go to the button `Remove` of the item that now has the whole index of the removed item. When that item is not shown or is absent, the focus SHALL go to the last shown `Remove`, and with no `Remove` to the select.

#### Scenario: Remove of the first shown item

- **WHEN** the list control of `outputs` holds 20 IDs and shows the last 8, and the designer activates `Remove` of the first shown item
- **THEN** the hub applies one `store/remove-reference`, the row shows `8 of 19 shown`, and the focus is on the second `Remove` of the shown items, which belongs to the item that followed the removed item

#### Scenario: Remove of the last item

- **WHEN** the list control of `outputs` holds 20 IDs and shows the last 8, and the designer activates `Remove` of the last item
- **THEN** the row shows `8 of 19 shown`, and the focus is on the last `Remove` of the shown items
