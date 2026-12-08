## MODIFIED Requirements

### Requirement: The asset list

The asset list SHALL show the mono label `Assets` and the number of assets in `fg-muted`, and one list item for each shown asset: the thumbnail, the label of the asset (`wishem/workbench/product-panel`) in `fg` UI text, the badge `Disabled` for a disabled asset, and the short ID and the number of uses as mono labels in `fg-muted`. An item SHALL NOT be a control. With no asset, it SHALL show the zero state with the label `Assets` and the text `No assets yet.`

#### Scenario: Two assets

- **WHEN** the list gets an asset with one use and a disabled asset with no use
- **THEN** it shows `Assets` and `2`, `1 use`, `0 uses`, and one badge `Disabled`

#### Scenario: A long name

- **WHEN** the label of an asset is longer than the column
- **THEN** the text wraps, and the list needs no horizontal scroll

#### Scenario: Twenty assets

- **WHEN** the list gets 20 assets
- **THEN** the header shows `Assets` and `20`, the number of all assets, and the list shows 8 items

### Requirement: The field row of a list of assets

The list control of an `asset-list` field SHALL use the list control of a list of references, and each item SHALL also show the thumbnail of its asset before the text. The text of an item and of an option SHALL be the text of the asset (`wishem/workbench/product-panel`): its label, `·`, and the short ID. The mono label of the type SHALL be `ASSET-LIST`. The states SHALL be those of the list control: saving, not saved, empty list, no value, and no change function.

#### Scenario: The accessible names

- **WHEN** the list control of the field `outputs` shows the item `Image, Generation · a_5f0e1d2c`
- **THEN** its button has the accessible name `Remove Image, Generation · a_5f0e1d2c`, the select has the accessible name `Add to outputs`, and the thumbnail is decorative

#### Scenario: A narrow column

- **WHEN** the row is shown in a container 320 pixels wide with an item whose label is longer than the column
- **THEN** the text wraps beside the thumbnail, the button `Remove` stays in view, and no part needs a horizontal scroll

### Requirement: The text of an item of a list of images

The candidate text SHALL be the label of the asset (`wishem/workbench/product-panel`) in `fg` and the short ID in the mono label style, or `no candidate` in `fg-muted`. The notes SHALL be a description list below the candidate text: each name in the mono label style and each value in `fg`, or `no notes` in `fg-muted`.

#### Scenario: An item with two notes

- **WHEN** an item has no candidate and the notes `{ "changed": 12, "dropped": "fills 40 %" }`
- **THEN** the item shows `no candidate` in `fg-muted`, and a description list with the names `changed` and `dropped` in the mono label style and the values `12` and `fills 40 %` in `fg`

#### Scenario: A narrow column

- **WHEN** the row is shown in the specimen "Field row, image list, narrow" of `Narrow.tsx`, a container 320 pixels wide, with a note whose value is longer than the column
- **THEN** the value wraps beside the thumbnail, the item number stays beside the thumbnail, the button `Clear` stays in view, and no part needs a horizontal scroll

#### Scenario: The keyboard

- **WHEN** the designer moves the focus with Tab through a row of 8 items or fewer
- **THEN** the focus goes to the button `Clear` and to no item

### Requirement: The field row of a component field

The field row of a `component` field SHALL show the mono label `COMPONENT` and a select with the colors, the border, and the focus ring of the select of a `reference` field. A field of the workbench SHALL group the options under the labels `Workbench` and `Product`. The select SHALL have the label of the field as its accessible name.

#### Scenario: The specimen of a valid reference

- **WHEN** a person opens the specimen "Field row, component"
- **THEN** it shows the label `target`, the mono label `COMPONENT`, a select whose selected option is `Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c`, and a button `Clear`

#### Scenario: A row while a change waits

- **WHEN** a change of the select waits for its outcome
- **THEN** the select is disabled, it has `aria-busy="true"`, and the mono label `Saving` shows beside it
