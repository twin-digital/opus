# Spec Delta

## MODIFIED Requirements

### Requirement: The section Component types

The left column of the product panel SHALL have a section with the name `Component types`, below the entity list and above the assets section. Its order SHALL be: the title row with the label `Component types` and the number of the component types of the model of the panel, the button `New component type`, the rows of the types, then the group `No component type`. With no input port, the button SHALL be disabled.

#### Scenario: The section

- **WHEN** the product panel shows
- **THEN** the section `Component types` with `New component type` is between the entity list and the section `Assets`

#### Scenario: The order of the section

- **WHEN** the model has the types `Coin` and `Image`
- **THEN** the section shows, in this order, the title row `Component types 2`, `New component type`, the rows `Coin` and `Image`

### Requirement: The parts that the product panel reads

The product panel SHALL read only the parts `product`, `store`, `constructs`, `product-asset-files`, `asset-files`, `product-bytes`, and `bytes` of the page port and the part `store` of the stage link. The requirement "The use of each part of the product panel" limits the reads. It SHALL read the parts of the asset files only for the label of an asset. A part of the asset files that is missing or not valid SHALL give no path.

#### Scenario: A part of the asset files that is not valid

- **WHEN** the part `product-asset-files` is not valid, and an asset of the product has no name and only an `Image` component
- **THEN** the assets section shows the asset with the label `Image`

#### Scenario: A late entry of the byte index

- **WHEN** the selected asset of the product has an image hash with no entry in `product-bytes`, and a client of the link sends `product-bytes/add` for that hash with `image/png`, width 2, and height 2
- **THEN** the header shows `image/png` and `2 × 2 px` with no reload

## ADDED Requirements

### Requirement: The code parts that the list of the component types reads

In addition to the parts of the requirement "The parts that the product panel reads", the product panel SHALL read the parts `product-code` and `code` of the page port. It SHALL read `product-code` for the list of the component types of the model `Game`, and `code` only for the list of the component types of the model `Workbench (tools)`.

#### Scenario: A code part that is missing

- **WHEN** the page port reads no part `product-code`
- **THEN** the list of the component types shows each type of the product with no mark, and no group `No component type`

#### Scenario: The code of the workbench

- **WHEN** the select `Model` is `Workbench (tools)`, and the part `code` has a script sidecar that names the workbench type `AppBar`
- **THEN** the row `AppBar` of the list shows the mark `Script`

#### Scenario: The code of the game

- **WHEN** the select `Model` is `Game`, and only the part `code` has a script sidecar that names the product type `Image`
- **THEN** the row `Image` shows no mark `Script`

### Requirement: The list shows each component type of the model

The section `Component types` SHALL show one row for each component type of the model of the select `Model`, also for a type that no entity and no asset uses. The rows SHALL be in the order of the labels, with upper case and lower case equal, and then in the order of the IDs. The list SHALL send no input.

#### Scenario: A new project

- **WHEN** a new project shows, with the types `Image` and `Position` and no entity
- **THEN** the section shows the rows `Image` and `Position`, in this order, and the title row shows `2`

#### Scenario: The order of the labels

- **WHEN** the model has the types `item`, `Coin`, and `Image`, in this order in the definitions
- **THEN** the rows are `Coin`, `Image`, `item`

#### Scenario: A model with no type

- **WHEN** the model of the panel has no component type
- **THEN** the section shows `No component types yet.` below `New component type`, and the title row shows `0`

### Requirement: A row shows the uses of its type

A row SHALL show the label of the type and, below it, the number of the entities and the assets with a component of the type: `0 entities`, `1 entity`, `<n> entities`, `1 asset`, `<n> assets`, or both joined with `and`.

#### Scenario: A type that nothing uses

- **WHEN** a new project shows
- **THEN** the row `Image` shows `0 entities`

#### Scenario: Entities and an asset

- **WHEN** two entities and one asset have a component of the type `Image`
- **THEN** the row `Image` shows `2 entities and 1 asset`

### Requirement: A row marks the script and the view of its type

A row SHALL show the badge `Script` when a script sidecar of the code part of the model names the type in `componentType`, and the badge `View` when one or more view sidecars name it. A type with no such sidecar SHALL show no badge. The badges SHALL be after the label.

#### Scenario: A type with a script and a view

- **WHEN** the code part has `scripts/Coin.script.json` and `views/Coin.view.json`, and each names the type `Coin`
- **THEN** the row `Coin` shows the badges `Script` and `View`

#### Scenario: A type with no script and no view

- **WHEN** no sidecar names the type `Image`
- **THEN** the row `Image` shows no badge

#### Scenario: A type with only a view

- **WHEN** only `views/Sprite.view.json` names the type `Sprite`
- **THEN** the row `Sprite` shows the badge `View` and no badge `Script`

### Requirement: A row opens the component type panel of its type

A row SHALL be a button. A click on a row, Enter, or Space SHALL open the component type panel of its type, for the model of the select `Model`. After `Back to the product panel` of a panel that a row opened, the focus SHALL go to the row of that type, and when the row is gone, to `New component type`.

#### Scenario: Open Image

- **WHEN** a new project shows, and the person clicks the row `Image`
- **THEN** the component type panel of `Image` shows with `No entity`

#### Scenario: Back to the row

- **WHEN** the person opens the panel of `Image` from its row, and presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on the row `Image`

#### Scenario: A type of the workbench

- **WHEN** the select `Model` is `Workbench (tools)`, and the person presses Enter on the row `AppBar`
- **THEN** the component type panel of the workbench type `AppBar` shows

### Requirement: The list of the component types with a keyboard

The rows SHALL have one tab stop: the row that last had the focus, else the first row. Tab SHALL move from `New component type` to that row, and from it to the next control after the list. ArrowDown and ArrowUp SHALL move the focus to the next and the previous row, with no wrap. Home and End SHALL move the focus to the first and the last row. A row with the focus SHALL show the focus ring.

#### Scenario: The arrow keys

- **WHEN** the rows are `Coin`, `Image`, and `Position`, the focus is on `New component type`, and the person presses Tab, ArrowDown, and ArrowDown
- **THEN** the focus is on the row `Position`

#### Scenario: One tab stop

- **WHEN** the focus is on the row `Coin`, and the person presses Tab
- **THEN** the focus leaves the list of the component types

#### Scenario: Enter opens the row with the focus

- **WHEN** the focus is on the row `Image`, and the person presses Enter
- **THEN** the component type panel of `Image` shows

### Requirement: The list stays usable with many types

The list SHALL show each row of a model with 50 component types, with no limit and no line of a long list. The 50 rows SHALL be one tab stop.

#### Scenario: Fifty types

- **WHEN** the model has 50 component types
- **THEN** the section shows 50 rows and the title row shows `50`, and one Tab from the row with the tab stop moves the focus out of the list

### Requirement: The group No component type

The section SHALL show the group `No component type` when the code part of the model has one or more script sidecars (`scripts/<name>.script.json`) or view sidecars (`views/<name>.view.json`) that name no component type of the model: the JSON is not an object, or `componentType` is not the ID of a type of the model. With no such sidecar, the section SHALL show no group.

#### Scenario: A script of a type that does not exist

- **WHEN** the code part has `scripts/Orphan.script.json` with a `componentType` that no type of the model has
- **THEN** the group `No component type` shows `Orphan.ts` with the badge `Script`, and no row of a type shows the script

#### Scenario: A view sidecar that is not valid JSON

- **WHEN** the code part has `views/Broken.view.json` with the text `{`
- **THEN** the group `No component type` shows `Broken.tsx` with the badge `View`

#### Scenario: No such sidecar

- **WHEN** each sidecar of the code part names a type of the model
- **THEN** the section shows no group `No component type`

### Requirement: The items of the group No component type

The group `No component type` SHALL list the file name of the code file of each such sidecar (`<name>.ts` or `<name>.tsx`) with the badge `Script` or `View`, in the order of the file names. An item SHALL NOT be a button and SHALL NOT be a tab stop.

#### Scenario: The items in order

- **WHEN** the loose sidecars are `views/Broken.view.json` and `scripts/Orphan.script.json`
- **THEN** the group shows `Broken.tsx` with the badge `View`, then `Orphan.ts` with the badge `Script`, and Tab does not stop on them

### Requirement: The list follows the model and the code

The list SHALL show each change of the model of the panel and of its code part with no reload. A definition file that a person adds to the model folder by hand SHALL show as a row in 5 seconds or less.

#### Scenario: A definition file by hand

- **WHEN** the workbench runs, and a person writes a new definition file with the label `Coin` in the `definitions` folder of the model
- **THEN** the row `Coin` shows in 5 seconds or less, with no reload

#### Scenario: The type of a script comes

- **WHEN** the group `No component type` shows `Coin.ts`, and a person adds the definition file of the type that its sidecar names
- **THEN** the row of that type shows the badge `Script`, and the group shows no `Coin.ts`

#### Scenario: The select Model

- **WHEN** the select `Model` changes from `Game` to `Workbench (tools)`
- **THEN** the list shows the types of the workbench model, and the marks and the group of the part `code`
