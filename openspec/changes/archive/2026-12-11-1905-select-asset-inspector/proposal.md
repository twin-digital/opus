---
issue: https://github.com/twin-digital/opus/issues/1905
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The asset rows of the product panel are read only. A designer cannot open an asset to see its picture, its media type, its size, and its values, and cannot change the fields of its components (review #1613, findings F12 and F14). Issue #1905 is part B of the split of #1666: the selection and the inspector. The actions (rename, replace, remove) come later in #1907 and use this selection.

## What Changes

- The asset list of the assets section is a listbox. A click, Enter, or Space selects an asset. The arrow keys, Home, and End move the focus between the rows. The selected row has the same mark as the selected entity.
- The product panel has one selection: an entity or an asset. A selection of an asset clears the selection of the entity, and the reverse.
- The inspector shows the selected asset: a header with the picture at 128 pixels, the media type, the size in pixels, and the number of uses, the check box `Enabled` of the asset, and the groups of its components with the field rows of the entity inspector. A change of a field sends the same store inputs as for an entity. The check box sends `<store>/set-asset-enabled`.
- The panel reads the entry of the image hash of the selected asset from the byte index of its store (`product-bytes` or `bytes`).
- The zero state of the inspector says `Select an entity or an asset to change it.`
- The toolkit `Thumbnail` gets the size `large` (128 pixels).
- The style guide shows the selected asset row, the large thumbnail, and the asset inspector, with screenshot tests and axe tests.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the assets section selects an asset, one selection in the panel, the inspector of an asset, the zero state text, and the parts that the panel reads.
- `wishem/design-system/component-catalog`: the asset list as a listbox, its keys and its Tab order, the large thumbnail, the header of the asset inspector, and the specimens of the style guide.

## Impact

- `@thrashplay/wishem-ui`: `Thumbnail` gets the prop `size`.
- `@thrashplay/wishem-workbench-app`: `AssetList`, `EntityInspector`, `ProductPanel`, `ProductTool`, the style guide, the unit tests, a new browser test with its own server, and the README.
- `nodejs/wishem/docs/designer-guide.md`: the selection of an asset.
- No change to `core`: the store inputs `set-field`, `clear-field`, the list inputs, `set-component-enabled`, and `set-asset-enabled` already find the components of an asset.
- `nodejs/wishem/docs/architecture/` (`README.md`, `render.mjs`, and the SVGs): the product panel reads one entry of `product-bytes` or `bytes` and sends `<store>/set-asset-enabled`.
- No change to a process, a container, or a package dependency.
