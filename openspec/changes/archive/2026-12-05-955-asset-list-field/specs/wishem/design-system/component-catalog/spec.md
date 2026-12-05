## ADDED Requirements

### Requirement: The field row of a list of assets

The list control of an `asset-list` field SHALL use the list control of a list of references, and each item SHALL also show the thumbnail of its asset before the text. The text of an item and of an option SHALL be the labels of the components of the asset, `·`, and the short ID. The mono label of the type SHALL be `ASSET-LIST`. The states SHALL be those of the list control: saving, not saved, empty list, no value, and no change function.

#### Scenario: The accessible names

- **WHEN** the list control of the field `outputs` shows the item `Image, Generation · a_5f0e1d2c`
- **THEN** its button has the accessible name `Remove Image, Generation · a_5f0e1d2c`, the select has the accessible name `Add to outputs`, and the thumbnail is decorative

#### Scenario: A narrow column

- **WHEN** the row is shown in a container 320 pixels wide with an item whose labels are longer than the column
- **THEN** the text wraps beside the thumbnail, the button `Remove` stays in view, and no part needs a horizontal scroll

### Requirement: The style guide shows the field row of a list of assets

The components section SHALL show the field row of a list of assets in each state of its list control, in light mode and in dark mode. The specimens SHALL use images of `data:` URLs.

#### Scenario: The states with a value

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, asset list" (two items with images, one option), "Field row, asset list, saving", "Field row, asset list, not saved", and "Field row, asset list, disabled" (no change function, each control disabled)

#### Scenario: The states with no item

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, asset list, empty" and "Field row, asset list, no value"

#### Scenario: The states of the thumbnails

- **WHEN** a person opens the components section
- **THEN** it shows the specimen "Field row, asset list, thumbnail states" with an item with no image, an item whose thumbnail is not shown, and an item whose thumbnail is loading

#### Scenario: The specimens of a list of assets

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `product` holds the seven specimens, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host
