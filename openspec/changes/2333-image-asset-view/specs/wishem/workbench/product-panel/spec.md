## ADDED Requirements

### Requirement: The inspector of an image asset opens its image tab

When the selected asset is an image asset of the product, the inspector SHALL show the button `Edit image` below the header of the asset. The button SHALL open the image tab of the asset and SHALL select it (`wishem/workbench/page-layout`, "The tabs of the open image assets"). A double click on an image asset of the assets section SHALL do the same. For an asset of the workbench model, and for an asset that is not an image asset, the inspector SHALL show no such button.

#### Scenario: An image asset of the product

- **WHEN** the designer selects the image asset `hero` of the product and presses `Edit image`
- **THEN** the tab `hero` is in the tab list and is selected, and its panel shows the stages of `hero`

#### Scenario: An asset of the workbench

- **WHEN** the designer selects `Workbench (tools)` and an asset with an `Image` component
- **THEN** the inspector shows no button `Edit image`
