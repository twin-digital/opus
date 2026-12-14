## RENAMED Requirements

- FROM: `### Requirement: The button Import selects files`
- TO: `### Requirement: The menu Add image selects files`

## MODIFIED Requirements

### Requirement: The menu Add image selects files

The assets section SHALL have a menu button `Add image` with the items `Add image from file...` and `New image asset...`. `Add image from file...` SHALL open the file dialog of the browser. The dialog SHALL offer the types `image/png`, `image/jpeg`, and `image/webp`, and SHALL permit more than one file. The import of selected files SHALL be the same as the import of dropped files. The designer SHALL be able to import with the keyboard only. With no input port, the menu button SHALL be disabled.

#### Scenario: A selected file

- **WHEN** the designer focuses `Add image`, presses Enter, selects `Add image from file...`, and selects `ring.png`
- **THEN** the asset is imported, and the focus is on `Add image`

#### Scenario: The same file two times

- **WHEN** the designer selects `ring.png`, waits for the result, and selects `ring.png` again
- **THEN** the model has two new assets, and each asset has its own asset file with the bytes of `ring.png`, for example `assets/ring.png` and `assets/ring-2.png`

#### Scenario: The pipeline of an imported asset

- **WHEN** the designer imports `ring.png`, selects the new asset, and presses `Edit image`
- **THEN** the image tab shows a pipeline with one file stage and the row `Result`

### Requirement: The results of an import

The assets section SHALL show a result for each file of the current import: `Waiting`, `Importing`, `Imported`, or the reason of the failure. A failed file SHALL NOT stop the files after it. A result of a refused `product/add-asset` SHALL say that the asset is not added and SHALL give the reason of the store. The results SHALL stay until the designer presses `Clear results` or starts an import with no file that waits or runs. After `Clear results`, the focus SHALL be on `Add image`.

#### Scenario: A refused add-asset

- **WHEN** the store refuses the `product/add-asset` input
- **THEN** the result shows `The asset is not added.` and the problem, the model has no new asset, `assets/` has no new file, and the blob and the entry of `product-bytes` stay

#### Scenario: A rewind between the upload and the asset

- **WHEN** a rewind removes the entry of the hash before the page sends `product/add-asset`
- **THEN** the store refuses the input, the result shows `The asset is not added.` and the problem, and a new drop of the file imports it

#### Scenario: A second try

- **WHEN** the designer drops the file again after that refusal
- **THEN** the route gives the same hash, the hub records no second `product-bytes/add`, and the page sends a new `product/add-asset`

#### Scenario: The hub stops after the upload

- **WHEN** the link ends before the answer to `product/add-asset`
- **THEN** the result shows `The connection ended before an answer. Look at the assets after it connects.`

#### Scenario: The connection fails in the upload

- **WHEN** the workbench process ends while a file uploads
- **THEN** the result shows `The connection to the workbench ended. Try again.`, and the page continues to try its link

#### Scenario: A name with markup

- **WHEN** the name of the file is `<img src=x onerror=alert(1)>.png`
- **THEN** the result shows the name as text

## ADDED Requirements

### Requirement: The dialog New image asset

`New image asset...` SHALL open a dialog with the optional fields `Name`, `Width`, and `Height`, and the buttons `Create` and `Cancel`. `Create` SHALL run the plan of `newImageAsset` with the source `empty` and the size of the two size fields, SHALL close the dialog, and SHALL open the image tab of the new asset. A size that is not valid SHALL show `From 1 to 1024` and SHALL keep the dialog open. A plan that is refused SHALL show its problem in the dialog.

#### Scenario: A blank image asset

- **WHEN** the designer types the name `block` and presses `Create`
- **THEN** the product has the new asset `block`, its picture is magenta and 32 by 32 pixels, and its image tab is open and selected

#### Scenario: A blank image asset with a size

- **WHEN** the designer types `16` in `Width` and in `Height` and presses `Create`
- **THEN** the pipeline component of the new asset has `width` 16 and `height` 16, and its picture is magenta and 16 by 16 pixels

#### Scenario: A product with no image type

- **WHEN** no definition of the product is an image type, and the designer presses `Create`
- **THEN** the dialog shows `The product has no image type: a component type with the fields bytes, width, and height.`, and the record holds no new input

### Requirement: The import route keeps bytes for a stage

With the query `store=workbench`, the import route SHALL keep the bytes of the file in each byte storage of the construct, SHALL give the hash and the entry, and SHALL make no asset file. Each check of the route SHALL apply.

#### Scenario: A file for a file stage

- **WHEN** the view of a `File` stage sends `ring.png` with `store=workbench`
- **THEN** the answer holds the hash, the byte index `bytes` has its entry, and the product has no new asset
