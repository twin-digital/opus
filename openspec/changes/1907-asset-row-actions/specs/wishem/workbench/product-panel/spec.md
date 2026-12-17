## ADDED Requirements

### Requirement: The inspector of an asset has Remove asset and Replace image

When an asset is selected, the heading line of the inspector SHALL show the quiet button `Remove asset`, with the accessible name `Remove asset <label> <short ID>`. The header of the asset SHALL show the quiet button `Replace image`, with the accessible name `Replace image of <label> <short ID>`. The inspector of an entity SHALL keep `Remove entity` and SHALL show neither button.

#### Scenario: The buttons of an asset

- **WHEN** the designer selects the asset `hero` of the product
- **THEN** the heading line shows `Remove asset`, the header shows `Replace image`, and the inspector shows no `Remove entity`

### Requirement: Delete on an asset row starts the removal

Delete on an option of the assets section SHALL select its asset and SHALL open the check of the removal in the inspector, as `Remove asset` does. Delete SHALL do nothing while the panel has no input port.

#### Scenario: Delete on a row

- **WHEN** the option `hero` has the focus, and the designer presses Delete
- **THEN** the asset `hero` is selected, the inspector shows the check of `hero`, and no input is sent

### Requirement: The check before the removal of an asset

Each removal of an asset SHALL open the check first, also when the asset has no use, because the asset holds its picture. The check SHALL show `Remove the asset <label> · <short ID>?`, then `It clears 1 use.` or `It clears <n> uses.` when the asset has uses, and then `Cancel` and the danger button `Remove`.

#### Scenario: An asset with no use

- **WHEN** the asset `hero` has no use, and the designer presses `Remove asset`
- **THEN** the check shows `Remove the asset hero · <short ID>?`, `Cancel`, and `Remove`, and no input is sent

#### Scenario: Two uses

- **WHEN** the `asset` field `sprite` of the entities `Player` and `Enemy` names the asset `hero`, and the designer presses `Remove asset`
- **THEN** the check shows `It clears 2 uses.`

### Requirement: The check lists the uses of the asset

For each use of the asset in the model of the panel (an `asset` value, an `asset-list` item, and the `candidate` of an `image-list` item), the check SHALL show one line `<field label> of <owner text>` below the text `These fields use the asset. The removal clears them:`. A line of an entity SHALL be a button that closes the check and selects the entity. A line of an asset SHALL be text. A use blocks nothing.

#### Scenario: The lines of two uses

- **WHEN** the field `sprite` of the entities `Player` and `Enemy` names the asset `hero`, and the designer presses `Remove asset`
- **THEN** the check shows the buttons `sprite of Player · <short ID>` and `sprite of Enemy · <short ID>`, and `Remove`

#### Scenario: Select a holder

- **WHEN** the check of `hero` is open, and the designer presses `sprite of Player · <short ID>`
- **THEN** the check closes, and the entity `Player` is selected

### Requirement: The check lists the fields that the removal of an asset breaks

The check of an asset SHALL show the `component` values that name a component of the asset, in the part `product` or the part `store`, with the text and the lines of the requirement "The check lists the fields that a removal breaks".

#### Scenario: A component field names the image component

- **WHEN** a `component` field of the entity `Player` names the image component of the asset `hero`, and the designer presses `Remove asset`
- **THEN** the check shows the line `<field label> of Player · <short ID>` below `These fields name a component that the removal removes. They show as not valid after it:`

### Requirement: The removal of an asset sends one input with clear

`Remove` of the check of an asset SHALL send one `<store>/remove-asset` input with the payload `{ asset, clear: true }`. After the input, the asset SHALL not be in the assets section, and each use SHALL be clear.

#### Scenario: Remove an asset with two uses

- **WHEN** the check of `hero` shows `It clears 2 uses.`, and the designer presses `Remove`
- **THEN** the hub records one `product/remove-asset` input with `clear: true`, the assets section has no `hero`, and the field `sprite` of `Player` and of `Enemy` has no value

#### Scenario: An asset of the workbench

- **WHEN** the designer selects `Workbench (tools)`, selects an asset, and removes it with the check
- **THEN** the hub records one `store/remove-asset` input with `clear: true`

### Requirement: An undo gives a removed asset back

The removal of an asset SHALL be one change step of the bar `Changes`. `Undo last change` after the removal SHALL give the asset, its components, and each cleared value back.

#### Scenario: Undo of a removal with two uses

- **WHEN** the designer removed the asset `hero` with two uses, and presses `Undo last change`
- **THEN** the assets section shows `hero` with `2 uses`, and the field `sprite` of `Player` and of `Enemy` names `hero`

### Requirement: The focus of the check of an asset

When the check of an asset opens, the focus SHALL go to `Cancel`. `Cancel` and Escape SHALL close the check, send nothing, and put the focus on the control that opened the check: the button `Remove asset`, or the option of the asset (Delete or the row menu). After the removal, the focus SHALL go to the assets section.

#### Scenario: Escape after Delete

- **WHEN** the designer opened the check with Delete on the option `hero`, and presses Escape
- **THEN** the check closes, no input is sent, and the focus is on the option `hero`

#### Scenario: After the removal

- **WHEN** the designer presses `Remove` of the check of `hero`
- **THEN** the focus is in the assets section

### Requirement: The states of the removal of an asset

While the `remove-asset` input waits, `Remove` of the check SHALL show its loading state, and a second press SHALL send nothing. After a refusal, the check SHALL show the alert `The asset is not removed.` and the reason. With no input port, `Remove asset` SHALL be disabled.

#### Scenario: A refused removal

- **WHEN** the designer presses `Remove` of the check of an asset, and the store refuses the input
- **THEN** the check stays open and shows `The asset is not removed.` and the reason

### Requirement: F2 and a double click rename an asset

F2 on an option of the assets section, and a double click on it that does not open an image tab (`Edit image`), SHALL open the name form of the asset over its row. The name form SHALL hold one text input with the label `Asset name` and the current name of the asset, or its label when it has no name. The focus SHALL go to the text input, with its text selected. With no input port, F2 and a double click SHALL do nothing.

#### Scenario: F2 on a row

- **WHEN** the option `hero` has the focus, and the designer presses F2
- **THEN** the row of `hero` shows the text input `Asset name` with the text `hero` selected, and the focus is in it

#### Scenario: A double click on an asset with no image tab

- **WHEN** the designer double clicks the asset `note`, which is not an image asset
- **THEN** the name form of `note` opens, and no image tab opens

#### Scenario: A double click on an image asset of the product

- **WHEN** the designer double clicks the image asset `hero` of the model `Game`
- **THEN** the image tab of `hero` opens, and no name form opens

### Requirement: The name form sends one input

Enter or a blur of the text input SHALL send one `<store>/set-asset-name` input with the asset, the text with no spaces at its ends, and new IDs for `componentType`, `field`, and `component`. A text equal to the current text SHALL close the form and send nothing. An empty text SHALL send the empty name, which clears the name. Escape SHALL close the form and send nothing.

#### Scenario: Rename to Hero

- **WHEN** the name form of `hero` is open, the designer types `Hero` and presses Enter
- **THEN** the hub records one `product/set-asset-name` input with the name `Hero`, the row shows `Hero`, and the form closes

#### Scenario: Escape

- **WHEN** the name form is open with a changed text, and the designer presses Escape
- **THEN** the form closes, no input is sent, and the focus is on the option of the asset

#### Scenario: An empty name

- **WHEN** the asset with the asset file `assets/hero.png` has the name `Hero`, and the designer saves an empty name
- **THEN** the hub records one `set-asset-name` input with the name `""`, and the row shows `hero`

### Requirement: Each place that shows an asset shows the new name

After a rename, the assets section, the heading of the inspector, the options of each `asset` field, the items and the options of each `asset-list` field, and the candidate of each `image-list` item SHALL show the new name, with no reload.

#### Scenario: An asset select

- **WHEN** the field `sprite` of `Player` names the asset `hero`, and the designer renames `hero` to `Hero`
- **THEN** the closed select of `sprite` shows `Hero` and the short ID, and its option is `Hero · <short ID>`

### Requirement: The states of the name form

While the `set-asset-name` input waits, the text input SHALL be read-only and the form SHALL show a spinner. After a refusal, the form SHALL stay open with the alert `The name is not saved.` and the reason, and the next edit SHALL clear the alert. After a save, the focus SHALL go to the option of the asset.

#### Scenario: A refused rename

- **WHEN** the designer saves a name, and the store refuses the input
- **THEN** the form stays open with the typed text, and shows `The name is not saved.` and the reason

### Requirement: Replace image uploads a file and sets the image of the asset

`Replace image` SHALL open the file picker of the web browser for one file. The page SHALL read the media type from the bytes of the file and upload the file with `POST /import`. The image field SHALL be the field of the picture of the header, else the first `bytes` field that accepts an image.

#### Scenario: Replace with a second PNG

- **WHEN** the asset `hero` has no image pipeline and is selected, and the designer presses `Replace image` and selects `Gold Ring.png`
- **THEN** the hub records one `product/set-field` input with the hash of `Gold Ring.png` on the image field of `hero`, and the header and the thumbnail show the new picture

#### Scenario: The stage

- **WHEN** two entities use the asset `hero` in the running product, and the designer replaces its image
- **THEN** the stage draws the new picture for each of the two entities

### Requirement: Replace image sets the file of a File stage

After the upload, when the first stage in the list of the pipeline of the asset is an enabled `File` stage, the page SHALL send one `store/set-field` input on the `file` field of that stage with the new hash. Else the page SHALL send one `product/set-field` input on the image field of the asset with the new hash.

#### Scenario: Replace the image of an asset with a File stage

- **WHEN** the image asset `hero` has a pipeline whose first stage is an enabled `File` stage, and the designer presses `Replace image` and selects `Gold Ring.png`
- **THEN** the hub records one `store/set-field` input with the hash of `Gold Ring.png` on the `file` field of that stage, and no `product/set-field` input

### Requirement: The refusals of Replace image

The page SHALL send no input when the file is empty, has more than 32 MiB, is not a PNG, JPEG, or WebP image, or has a media type that the image field does not accept. Then, and after a failed upload or a refused input, the header SHALL show the alert `The image is not replaced.` and the reason. The next press of `Replace image` SHALL clear the alert.

#### Scenario: A file that the field does not accept

- **WHEN** the image field of the asset accepts only `image/png`, and the designer selects `gold.jpg`
- **THEN** the header shows `The image is not replaced. The field accepts only image/png files.`, and no file is uploaded

### Requirement: When Replace image is disabled

`Replace image` SHALL be disabled when the panel shows the model `Workbench (tools)`, when the asset has no `bytes` field that accepts an image, and when the panel has no input port. While the upload or the input waits, `Replace image` SHALL show its loading state, and a second press SHALL do nothing.

#### Scenario: The workbench model

- **WHEN** the designer selects `Workbench (tools)` and then an asset
- **THEN** `Replace image` is disabled

### Requirement: The row menu of an asset

Each option of the assets section SHALL have a row menu (`Menu` of `ui`) with the label `Asset actions` and the items `Rename` (shortcut `F2`), `Replace image`, and `Remove` (shortcut `Delete`). A right click, Shift+F10, or the menu key on the option SHALL open it. Each item SHALL do the same as its key or its button, and SHALL be disabled when that control is disabled. With no input port, the menu SHALL not open.

#### Scenario: Rename from the menu

- **WHEN** the designer opens the row menu of `hero` and chooses `Rename`
- **THEN** the name form of `hero` opens, and the focus is in its text input

#### Scenario: Replace in the workbench model

- **WHEN** the panel shows `Workbench (tools)`, and the designer opens the row menu of an asset
- **THEN** the item `Replace image` is disabled

## MODIFIED Requirements

### Requirement: The header of the asset inspector

The header SHALL show the picture of the asset at 128 pixels, and the rows `Media type`, `Size`, and `Uses`. The picture SHALL be the image of the thumbnail of the asset (see "A thumbnail shows the image of an asset"). `Media type` SHALL be the media type of the entry of that hash in the byte index of the store of the panel, and `Size` SHALL be `<width> × <height> px` of that entry. `Uses` SHALL be the number of uses of the asset, as in the assets section.

#### Scenario: An imported PNG

- **WHEN** the selected asset has the image of `hero.png`, 2 by 2 pixels, and no use
- **THEN** the header shows `image/png`, `2 × 2 px`, `0 uses`, and the quiet button `Replace image`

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

### Requirement: The inspector removes an entity and a component

The inspector SHALL show the button `Remove entity` at the end of the heading line, with the accessible name `Remove entity <name> <short ID>`, and the button `Remove` at the end of the legend line of each group, with the accessible name `Remove the component <type label> <short ID>`. A press SHALL send one `<store>/remove-entity` or `<store>/remove-component` input at once when the removal has no impact, and SHALL show the check first when it has an impact.

#### Scenario: A component with no value

- **WHEN** the designer presses `Remove` of a component that has no field value and that no `component` value names
- **THEN** the page sends one `product/remove-component` input with that component, and shows no check

#### Scenario: A component with a value

- **WHEN** the designer presses `Remove` of a component that has one field value
- **THEN** the page shows the check, and sends no input

#### Scenario: The heading line of an asset

- **WHEN** the designer selects an asset
- **THEN** the heading line shows `Remove asset` and no `Remove entity`, as "The inspector of an asset has Remove asset and Replace image" says

### Requirement: The check before a removal

The check SHALL show the question `Remove the entity <name> · <short ID>?`, `Remove the component <type label> · <short ID>?`, or `Remove the asset <label> · <short ID>?`, then `It loses 1 value.` or `It loses <n> values.` when the removal drops values. With no field that blocks the removal, it SHALL show `Cancel` and the danger button `Remove`, and `Remove` SHALL send the input of the removal. One check SHALL show at a time.

#### Scenario: Two values

- **WHEN** the designer presses `Remove entity` of `Counter, Color`, which has two values
- **THEN** the check shows `Remove the entity Counter, Color · <short ID>?`, `It loses 2 values.`, `Cancel`, and `Remove`

#### Scenario: An asset

- **WHEN** the designer presses `Remove asset` of `hero`
- **THEN** the check shows `Remove the asset hero · <short ID>?`, `Cancel`, and `Remove`

### Requirement: The focus of the check

When the check opens, the focus SHALL go to `Cancel`. `Cancel` and Escape SHALL close the check, send nothing, and put the focus on the control that opened it: the remove button, or the option of the asset row when Delete or the row menu opened the check.

#### Scenario: Escape

- **WHEN** the check of a component is open and the designer presses Escape
- **THEN** the check closes, no input is sent, and the focus is on the button `Remove` of that component
