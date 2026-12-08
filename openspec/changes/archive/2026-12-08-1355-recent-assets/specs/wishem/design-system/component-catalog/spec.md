## MODIFIED Requirements

### Requirement: The asset list

The asset list SHALL show the mono label `Assets` and the number of assets in `fg-muted`, and one list item for each shown asset: the thumbnail, the labels of the components in `fg` UI text, the badge `Disabled` for a disabled asset, and the short ID and the number of uses as mono labels in `fg-muted`. An item SHALL NOT be a control. With no asset, it SHALL show the zero state with the label `Assets` and the text `No assets yet.`

#### Scenario: Two assets

- **WHEN** the list gets an asset with one use and a disabled asset with no use
- **THEN** it shows `Assets` and `2`, `1 use`, `0 uses`, and one badge `Disabled`

#### Scenario: A long name

- **WHEN** the labels of an asset are longer than the column
- **THEN** the text wraps, and the list needs no horizontal scroll

#### Scenario: Twenty assets

- **WHEN** the list gets 20 assets
- **THEN** the header shows `Assets` and `20`, the number of all assets, and the list shows 8 items

### Requirement: The control of a long list

Above the limit, the row of an `image-list` field, the list control of an `asset-list` field, and the asset list SHALL show one line above the items: the count text in `text-ui` and `fg-muted`, and the button `Show all <count>` or `Show the last 8` in the `quiet` variant of `Button`. The control SHALL use only the tokens and the components of the catalog. The line SHALL wrap in a container 320 pixels wide.

#### Scenario: The line of a long list

- **WHEN** the row of the field `images` holds 20 items
- **THEN** the line above the list shows `8 of 20 shown` and the quiet button `Show all 20`, and the list starts at the number 13

#### Scenario: A narrow column

- **WHEN** the row of a long list is shown in a container 320 pixels wide
- **THEN** the button of the long list and the button `Clear` stay in view, and no part needs a horizontal scroll

#### Scenario: The line of a long asset list

- **WHEN** the asset list gets 20 assets
- **THEN** the line below the header and above the items shows `8 of 20 shown` and the quiet button `Show all 20`, and the list shows the last 8 assets

### Requirement: The style guide shows the control of a long list

The components section SHALL have the group `long-lists`, in light mode and in dark mode, with thirteen specimens of the control of a long list. The specimens SHALL use images of `data:` URLs.

#### Scenario: The specimens of a long list

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `long-lists` holds the thirteen specimens "Field row, image list, eight", "Field row, image list, nine", "Field row, image list, long", "Field row, image list, long, all shown" (10 items), "Field row, asset list, long", "Field row, asset list, long, all shown" (10 items), "Field row, asset list, long, disabled", "Field row, asset list, long, saving", "Field row, image list, long, narrow", "Field row, asset list, long, narrow", "Asset list, long" (20 assets), "Asset list, long, all shown" (10 assets), and "Asset list, long, narrow" (20 assets), axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The narrow specimens

- **WHEN** a test sets the viewport to 390 pixels wide
- **THEN** the two narrow specimens of a field row need no horizontal scroll, and the button of the long list and the button `Clear` of each are in view

#### Scenario: The narrow asset list

- **WHEN** a test sets the viewport to 390 pixels wide
- **THEN** the specimen "Asset list, long, narrow" needs no horizontal scroll, and its button `Show all 20` is in view

## ADDED Requirements

### Requirement: The long asset list with a keyboard and a screen reader

The button of the long asset list SHALL be a native button with `aria-expanded` (`false` for the last 8, `true` for all) and `aria-controls` that names the list. Its accessible name SHALL be its text and the word `assets`, for example `Show all 20 assets`. The list SHALL have the count text as its description. After an activation, the focus SHALL stay on the button. An item SHALL get no focus.

#### Scenario: Activation with the keyboard

- **WHEN** the button `Show all 20 assets` has the focus and the designer presses Enter
- **THEN** the list shows 20 items, the button has the name `Show the last 8 assets` and `aria-expanded="true"`, and the focus stays on it

#### Scenario: The Tab order of the section

- **WHEN** the designer moves the focus with Tab through the assets section of the panel with 20 assets and no import result
- **THEN** the focus goes to `Import PNG`, then to the button of the long list, and to no item
