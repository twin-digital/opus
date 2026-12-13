---
issue: https://github.com/twin-digital/opus/issues/2284
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

A designer reads the pixel positions of an image from a screenshot of the page. The page shows the image only as a thumbnail of 128 pixels, with no numbers. In the design trial c02, an error of 1 pixel failed a try. The page must show each pixel of an image with its exact column and row number, in one screenshot.

## What Changes

- The inspector of an asset shows a pixel view below the header. The pixel view draws the image of the asset at an integer zoom with no smoothing, with a line between each two pixels.
- The pixel view numbers the columns at the top and the rows at the start. The numbers are 0-based, the same as the `x` and `y` values of a pixel position. When a cell is too small for a number, the view numbers each 4th or each 8th column and row, and always the first and the last.
- The pixel view shows `<width> × <height> px`. It follows a new hash with no reload.
- An image larger than 64 × 64 pixels, an image of unknown size, an image that does not load, and an asset with no image each show a text in place of the grid.
- The style guide shows the pixel view in each state, at the full width and at 390 pixels.
- The designer guide tells the designer to read pixel positions from the pixel view.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: ADDED requirements for the pixel view of an asset: the grid, the zoom, the numbers, the size text, the states, and the update on a new hash. The requirement "The header of the asset inspector" does not change.
- `wishem/design-system/component-catalog`: ADDED requirements for the look of the pixel view and for its specimens in the style guide.

## Impact

- `nodejs/wishem/workbench-app`: a new component `PixelView` with its zoom and label functions, its use in `EntityInspector`, the specimens in the style guide, a browser test, and two PNG fixtures.
- `nodejs/wishem/docs/designer-guide.md`: one paragraph about the pixel view.
- No change to the link, the hub, the byte index, or a stored file. The pixel view uses the hash and the byte index entry that the header already gets.
- Possible follow-up (not in this change): a rule in the agent guide for the preview of an image in an agent-made tool panel (option C of the plan rulings).
