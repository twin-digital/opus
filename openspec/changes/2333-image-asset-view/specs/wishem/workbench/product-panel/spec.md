## ADDED Requirements

### Requirement: The inspector of an image asset shows the asset view

When the selected asset is an asset of the product for which `readPipeline` gives a pipeline, the inspector SHALL show the asset view (`wishem/image-pipeline/asset-view`) below the header and the enlarged picture, and above the check box `Asset enabled`. For an asset of the workbench model, and for an asset with no picture, the inspector SHALL show no asset view.

#### Scenario: An image asset of the product

- **WHEN** the designer selects the image asset `hero` of the product
- **THEN** the inspector shows the header, the enlarged picture, the section `Stages`, the check box `Asset enabled`, and the group of the image component

#### Scenario: An asset of the workbench

- **WHEN** the designer selects `Workbench (tools)` and an asset with an `Image` component
- **THEN** the inspector shows no section `Stages`
