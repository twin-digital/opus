## MODIFIED Requirements

### Requirement: The product panel

The product panel SHALL show the entity list, the assets section, and the inspector on `surface`, with lines in `line` between them. At a viewport width of 768 pixels or more, the list and the section SHALL be one column of 288 pixels, and the inspector SHALL take the rest. Else they SHALL be one above the other in this order, and each field row SHALL show its label above its control. The list SHALL be a `nav` with the name `Entities`, and the assets a `section` with the name `Assets`.

#### Scenario: A narrow viewport

- **WHEN** the product panel is shown in a viewport 390 pixels wide
- **THEN** the list is above the assets section, the assets section is above the inspector, and no part of the panel needs a horizontal scroll

#### Scenario: A wide viewport

- **WHEN** the product panel is shown in a viewport 1280 pixels wide
- **THEN** the column of the list and the section is at the start, the list is 288 pixels wide at the left, the assets section is below the list with the same width, and the inspector is at their right

## ADDED Requirements

### Requirement: The field row of an asset field

The field row of an `asset` field SHALL use the select of the field row of a `component` field, with one option for each asset that it gets and no group label. The states SHALL be those of a select of the field row.

#### Scenario: An asset

- **WHEN** the row gets two assets and the ID of the second
- **THEN** the select shows the text of the second, for example `Image · a_5f0e1d2c`

#### Scenario: A value that is not an option

- **WHEN** the row holds an ID that no option has
- **THEN** the select shows one disabled option that is selected, with the text of the value, or its short ID when the row has no text for it

#### Scenario: A refused change

- **WHEN** the change function gives a refusal
- **THEN** the line below the select shows `The value is not saved.` and the reason in `danger-text`, in an element with the role `alert`

### Requirement: The asset list

The asset list SHALL show the mono label `Assets` and the number of assets in `fg-muted`, and one list item for each asset: the thumbnail, the labels of the components in `fg` UI text, the badge `Disabled` for a disabled asset, and the short ID and the number of uses as mono labels in `fg-muted`. An item SHALL NOT be a control. With no asset, it SHALL show the zero state with the label `Assets` and the text `No assets yet.`

#### Scenario: Two assets

- **WHEN** the list gets an asset with one use and a disabled asset with no use
- **THEN** it shows `Assets` and `2`, `1 use`, `0 uses`, and one badge `Disabled`

#### Scenario: A long name

- **WHEN** the labels of an asset are longer than the column
- **THEN** the text wraps, and the list needs no horizontal scroll

### Requirement: The thumbnail

The thumbnail SHALL be a square of 48 pixels on `ground` with a border in `line`. It SHALL show the full image with its aspect ratio, and an image that is smaller than the square SHALL be made larger with no smoothing. It SHALL have the states loading, shown, no image, and not shown. Loading SHALL be the empty square. The other two SHALL show the mono text `no image` and `not shown` in `fg-muted`. The image SHALL be decorative for a screen reader, and the browser SHALL NOT start a drag of it.

#### Scenario: A wide image

- **WHEN** the thumbnail gets an image of 3 by 1 pixels
- **THEN** the image is 46 pixels wide or more and keeps its ratio in the square

#### Scenario: A drag of the thumbnail

- **WHEN** the designer drags the thumbnail
- **THEN** the browser starts no drag, and the page shows no overlay

### Requirement: The import controls

The button `Import PNG` SHALL be the maker variant, as an action of the designer. Each result SHALL show the name of the file and its state: waiting and importing in `fg-muted`, imported in `success-text`, and a failure in `danger-text`. The list of results SHALL be in an element with the role `status`. The button `Clear results` SHALL be a quiet button. The overlay SHALL cover the viewport, SHALL NOT take pointer events, and SHALL show its text on `surface` with a dashed border in `maker`.

#### Scenario: The overlay in forced states

- **WHEN** a person opens the style guide
- **THEN** it shows the overlay in a frame with no drag, in light mode and in dark mode

#### Scenario: A change of one result

- **WHEN** the state of one of 20 results changes
- **THEN** the element with the role `status` has `aria-atomic` `false`, so a screen reader reads only the changed text

#### Scenario: A long file name

- **WHEN** a result has a name of 255 characters with no space
- **THEN** the name wraps in the column, and no part needs a horizontal scroll

#### Scenario: A narrow viewport

- **WHEN** the section is shown in a viewport 390 pixels wide
- **THEN** the button, the results, and the list have the full width, and no part needs a horizontal scroll

### Requirement: The style guide shows the asset components

The components section SHALL show, in light mode and in dark mode, the specimens "Field row, asset", "Field row, asset, no value", "Field row, asset, not an option", "Field row, asset, not saved", "Thumbnail" in each state, "Asset list", "Asset list, empty", "Import, idle", "Import, disabled", "Import, results", "Import, overlay", and "Product panel" with the assets section. The specimens SHALL use images of `data:` URLs.

#### Scenario: The asset specimens

- **WHEN** a person opens the components section
- **THEN** it shows each specimen, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host
