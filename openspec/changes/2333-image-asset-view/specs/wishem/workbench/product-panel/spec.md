## ADDED Requirements

### Requirement: The inspector of an image asset opens its image tab

When the selected asset is an image asset of the product, the inspector SHALL show the button `Edit image` below the header of the asset. The button SHALL open the image tab of the asset and SHALL select it (`wishem/workbench/page-layout`, "The tabs of the open image assets"). A double click on an image asset of the assets section SHALL do the same. For an asset of the workbench model, and for an asset that is not an image asset, the inspector SHALL show no such button.

#### Scenario: An image asset of the product

- **WHEN** the designer selects the image asset `hero` of the product and presses `Edit image`
- **THEN** the tab `hero` is in the tab list and is selected, and its panel shows the stages of `hero`

#### Scenario: An asset of the workbench

- **WHEN** the designer selects `Workbench (tools)` and an asset with an `Image` component
- **THEN** the inspector shows no button `Edit image`

## MODIFIED Requirements

### Requirement: The focus when the button of the assets section goes away

When the button of the long list of the assets section goes away while it has the focus, the focus SHALL go to the first enabled button of the section. When the section has no enabled button, the focus SHALL go to the asset list.

#### Scenario: A rewind while the button has the focus

- **WHEN** the button `Show the last 8 assets` has the focus, the menu button `Add image` is enabled, and a client of the link sends `hub/rewind` to a state with 3 assets
- **THEN** the section shows the 3 items and no button of a long list, and the focus is on the menu button `Add image`
