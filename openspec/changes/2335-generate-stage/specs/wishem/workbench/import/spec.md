## ADDED Requirements

### Requirement: The menu Add image makes an image asset with a generate stage

The menu `Add image` SHALL have the item `Generate image...` between `Add image from file...` and `New image asset...`. The item SHALL run the plan of `newImageAsset` with the source `generate`, SHALL select the new asset, and SHALL select its stage `Generate`.

#### Scenario: Generate image

- **WHEN** the designer selects `Generate image...`
- **THEN** the product has a new image asset with a magenta picture, its pipeline has the one stage `Generate`, and the panel shows the view of `Generate`

## MODIFIED Requirements

### Requirement: The menu Add image selects files

The assets section SHALL have a menu button `Add image` with the items `Add image from file...`, `Generate image...`, and `New image asset...`, in that order. `Add image from file...` SHALL open the file dialog of the browser. The dialog SHALL offer the types `image/png`, `image/jpeg`, and `image/webp`, and SHALL permit more than one file. The import of selected files SHALL be the same as the import of dropped files. The designer SHALL be able to import with the keyboard only. With no input port, the menu button SHALL be disabled.

#### Scenario: A selected file

- **WHEN** the designer focuses `Add image`, presses Enter, selects `Add image from file...`, and selects `ring.png`
- **THEN** the asset is imported, and the focus is on `Add image`

#### Scenario: The same file two times

- **WHEN** the designer selects `ring.png`, waits for the result, and selects `ring.png` again
- **THEN** the model has two new assets, and each asset has its own asset file with the bytes of `ring.png`, for example `assets/ring.png` and `assets/ring-2.png`

#### Scenario: The pipeline of an imported asset

- **WHEN** the designer imports `ring.png`, selects the new asset, and presses `Edit image`
- **THEN** the image tab shows a pipeline with one file stage and the row `Result`
