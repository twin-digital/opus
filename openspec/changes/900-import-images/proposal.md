---
issue: https://github.com/twin-digital/opus/issues/900
milestone: https://github.com/twin-digital/opus/milestone/26
---

# Proposal

## Why

A designer can add an image to a product only with a file in the product folder and an input from a tool. The workbench
shows no asset, and an `asset` field shows an ID. The designer must be able to drop an image on the page, see it, and
select it.

## What Changes

- **Asset select.** The row of an `asset` field is a select of the assets that meet its requirement. It was a text field.
- **Assets section.** The product panel shows each asset of the model with a thumbnail, the labels of its components, its
  short ID, the badge `Disabled`, and its number of uses. The thumbnail uses `GET /bytes/<hash>` of #897.
- **Import route.** The workbench process answers `POST /import` on 127.0.0.1. It keeps the bytes of one PNG file and
  sends no input to the model.
- **Import in the page.** The designer drops PNG files on the page, or presses `Import PNG`. The page posts each file and
  sends `product/add-asset` through its input port, so a rewind removes the asset.
- **Results.** The page shows a result for each file, with the reason of each failure.
- **Not in this change.** Other media types (SVG, JPEG, WebP, audio), the select of a type for an import, a rename, a
  removal, or an edit of an asset in the panel, a drop on an `asset` field or on an entity, an import to the workbench
  model, a button that undoes, and an asset browser with a search.

## Capabilities

### New Capabilities

- `wishem/workbench/import`: the import route, the drop target, the button, the limits, and the results.

### Modified Capabilities

- `wishem/workbench/product-panel`: the asset select, the assets section, and the thumbnails. The requirement "A bytes
  field and an asset field have a text field" becomes "A bytes field has a text field".
- `wishem/design-system/component-catalog`: the asset list, the thumbnail, the import controls, and the layout of the
  product panel.
- `wishem/architecture/diagrams`: the container diagram, the component diagram of the workbench process, and the
  component diagram of the page.

## Impact

- `nodejs/wishem/workbench-app`: page, start script, style guide, tests, README.
- `nodejs/wishem/docs`: architecture, glossary, concepts, designer guide, test guide.
- No change of the API of `core`, `host-nodejs`, or the link.
- Dependencies: #897 (merged before Task 2). #898 (merged and archived before Task 1) changes the sample product, the component
  diagram of the page, and the tests of the shared server 4194.
