## MODIFIED Requirements

### Requirement: The inspector

The inspector SHALL show the name of the entity as a heading, the full ID as a mono label in `fg-muted`, and one group for each component, with the label of the component type and the short ID of the component as the legend of the group and one field row for each field. With no entity and no asset, it SHALL show the zero state with the label `Inspector` and the text `Select an entity or an asset to change it.`. The legend label can be a quiet button that opens the component type.

#### Scenario: The groups of the sample entity

- **WHEN** the inspector gets the sample entity
- **THEN** it shows the heading `Counter, Color`, the checkbox `Enabled` of the entity, the groups `Counter` and `Color` in this order, each with the short ID of its component and its checkbox `Enabled`, and one field row in each group

#### Scenario: Nothing selected

- **WHEN** the inspector gets no entity and no asset
- **THEN** it shows the zero state with the label `Inspector` and the text `Select an entity or an asset to change it.`

### Requirement: The asset list

The asset list SHALL show the mono label `Assets` and the number of assets in `fg-muted`, and one list item for each shown asset: the thumbnail, the label of the asset (`wishem/workbench/product-panel`) in `fg` UI text, the badge `Disabled` for a disabled asset, and the short ID and the number of uses as mono labels in `fg-muted`. Each item SHALL be an option of a listbox with the name `Assets`. With no asset, it SHALL show the zero state with the label `Assets` and the text `No assets yet.`

#### Scenario: Two assets

- **WHEN** the list gets an asset with one use and a disabled asset with no use
- **THEN** it shows `Assets` and `2`, `1 use`, `0 uses`, and one badge `Disabled`

#### Scenario: A long name

- **WHEN** the label of an asset is longer than the column
- **THEN** the text wraps, and the list needs no horizontal scroll

#### Scenario: Twenty assets

- **WHEN** the list gets 20 assets
- **THEN** the header shows `Assets` and `20`, the number of all assets, and the list shows 8 items

### Requirement: The long asset list with a keyboard and a screen reader

The button of the long asset list SHALL be a native button with `aria-expanded` (`false` for the last 8, `true` for all) and `aria-controls` that names the list. Its accessible name SHALL be its text and the word `assets`, for example `Show all 20 assets`. The list SHALL have the count text as its description. After an activation, the focus SHALL stay on the button. The list SHALL be one stop of the Tab order (see "The asset list with a keyboard").

#### Scenario: Activation with the keyboard

- **WHEN** the button `Show all 20 assets` has the focus and the designer presses Enter
- **THEN** the list shows 20 items, the button has the name `Show the last 8 assets` and `aria-expanded="true"`, and the focus stays on it

#### Scenario: The Tab order of the section

- **WHEN** the designer moves the focus with Tab through the assets section of the panel with 20 assets, no selected asset, and no import result
- **THEN** the focus goes to `Import PNG`, then to the button of the long list, then to the first shown option, and then out of the section

### Requirement: The thumbnail

The default thumbnail (size `small`) SHALL be a square of 48 pixels on `ground` with a border in `line`. It SHALL show the full image with its aspect ratio, and an image that is smaller than the square SHALL be made larger with no smoothing. Its states SHALL be loading (the empty square), shown, no image, and not shown. The last two SHALL show the mono text `no image` and `not shown` in `fg-muted`. The image SHALL be decorative for a screen reader, and the browser SHALL NOT start a drag of it.

#### Scenario: A wide image

- **WHEN** the thumbnail gets an image of 3 by 1 pixels
- **THEN** the image is 46 pixels wide or more and keeps its ratio in the square

#### Scenario: A drag of the thumbnail

- **WHEN** the designer drags the thumbnail
- **THEN** the browser starts no drag, and the page shows no overlay

## ADDED Requirements

### Requirement: The selected asset item

The selected item of the asset list SHALL have `aria-selected="true"`, a bar in `accent` at its start edge, and its label in `accent-text`. Each other item SHALL have `aria-selected="false"` and a transparent bar. An item SHALL show `ground` on hover, and the option with the focus SHALL show a focus ring in `accent`.

#### Scenario: The selected item

- **WHEN** the asset list shows three assets and the second one is selected
- **THEN** only the second option has `aria-selected="true"`, and its label has the color of `accent-text`

### Requirement: The large thumbnail

The thumbnail with the size `large` SHALL be a square of 128 pixels. It SHALL have the same colors, states, texts, and rules as the thumbnail of 48 pixels.

#### Scenario: A large thumbnail

- **WHEN** the thumbnail with the size `large` gets an image of 2 by 2 pixels
- **THEN** the square is 128 pixels wide, and the image fills it with no smoothing

#### Scenario: No image

- **WHEN** the thumbnail with the size `large` gets no hash
- **THEN** it shows the mono text `no image` in `fg-muted` in the square of 128 pixels

### Requirement: The asset list with a keyboard

The asset list SHALL have one option in the Tab order: the selected option when it is shown, else the option that last had the focus when it is shown, else the first shown option. Down and Up SHALL move the focus to the next and the previous shown option, and SHALL stop at the ends. Home and End SHALL move the focus to the first and the last shown option. Enter and Space SHALL select the option with the focus. A move of the focus SHALL NOT select.

#### Scenario: Arrow keys and Enter

- **WHEN** the first of three options has the focus, and the designer presses Down two times and then Enter
- **THEN** the focus is on the third option, and the list calls its select function one time with the ID of the third asset

#### Scenario: The ends of the list

- **WHEN** the last option has the focus, and the designer presses Down, then Home
- **THEN** the focus stays on the last option after Down, and goes to the first option after Home

#### Scenario: The focused option goes away

- **WHEN** an option has the focus, and its asset goes out of the shown items
- **THEN** the focus goes to the option of the Tab order, or to the list when no option is shown

### Requirement: The header of the asset inspector

The inspector of an asset SHALL show the label of the asset as a heading, the full ID as a mono label in `fg-muted`, and below them the header: the large thumbnail and a list of the terms `Media type`, `Size`, and `Uses` as mono labels in `fg-muted`, each with its value in `fg` UI text. At a width of 390 pixels the list SHALL go below the picture. The check box `Enabled` of the asset and the groups of its components SHALL follow the header, as for an entity.

#### Scenario: The header of an image asset

- **WHEN** the inspector gets an asset with a PNG of 2 by 2 pixels and one use
- **THEN** it shows the large thumbnail, `Media type` `image/png`, `Size` `2 × 2 px`, and `Uses` `1 use`

#### Scenario: A narrow viewport

- **WHEN** the inspector of an asset is shown in a viewport 390 pixels wide
- **THEN** the list of the header is below the picture, and no part needs a horizontal scroll

### Requirement: The style guide shows the asset selection and the asset inspector

The components section SHALL show, in light mode and in dark mode, the specimens "Thumbnail, large" in each state, "Asset list, selected", "Asset list, selected, focus", "Inspector, an asset", "Inspector, an asset, no image", and "Product panel, asset selected". The specimens SHALL use images of `data:` URLs. The screenshot tests and the accessibility tests of the components section SHALL cover them, at the full width and at a width of 390 pixels.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows each specimen, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The selected row and the focus ring

- **WHEN** a person looks at "Asset list, selected, focus"
- **THEN** the selected option shows the bar in `accent`, and a different option shows the focus ring in `accent`
