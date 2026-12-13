## ADDED Requirements

### Requirement: The menu Add image makes an image asset with a generate stage

The menu `Add image` SHALL have the item `Generate image...` between `Add image from file...` and `New image asset...`. The item SHALL run the plan of `newImageAsset` with the source `generate`, SHALL select the new asset, and SHALL select its stage `Generate`.

#### Scenario: Generate image

- **WHEN** the designer selects `Generate image...`
- **THEN** the product has a new image asset with a magenta picture, its pipeline has the stages `Generate` and `Result`, and the panel shows the view of `Generate`
