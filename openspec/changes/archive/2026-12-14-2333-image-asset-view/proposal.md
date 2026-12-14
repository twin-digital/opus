---
issue: https://github.com/twin-digital/opus/issues/2333
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

`2332-image-pipeline-core` makes an image asset a pipeline, but a designer cannot see it. The inspector of an asset shows one picture and the field rows of its components. The owner decided the form of the asset view: a list of the stages with controls to add and remove, and a larger panel with the view of the selected stage (#2330). The owner also decided the menu actions that make an image asset.

## What Changes

- An image asset opens in its own tab of the left column (the owner selected this form on 2026-12-13). The inspector of an image asset gets the button `Edit image`, which opens the tab.
- The image tab has a head with the picture and the enlarged picture; a list at the left with the stages and the row `Result`; and the panel of the selected row at the right.
- The list of the stages shows the name, the state, and the number of outputs of each stage. It has `Add step` (a menu of the stage types), and the controls to remove, to move, and to turn a step off and on.
- The panel of a stage shows the status of its task with `Stop`, the run button of a stage that costs money or that failed, its problem, then the view of the stage type, or a row for each setting, or a zero-state message, and then the pictures of the stage with the control to select its output.
- The stage type `File` gets a view. It is a file of the package and follows the rules of a project view.
- The panel of the row `Result` shows the pick, the size, and the color of the blank picture of the pipeline component (owner, 2026-12-13).
- The page sends a run of a view to a script with a secret only from a click.
- The button `Import images` of the assets section becomes the menu `Add image` with `Add image from file...` and `New image asset...`.
- A pipeline entity has no tool tab and no place in the app bar line.
- The import route keeps the bytes of a file for a file stage in each byte storage, with no new asset.
- The style guide shows each new component in each state.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/asset-view`: the image tab, the list of the stages, the panel of a stage, the panel of the result, the output control, and the view of `File`.

### Modified Capabilities

- `wishem/workbench/product-panel`: the inspector of an image asset has the button `Edit image`.
- `wishem/workbench/import`: the menu `Add image` takes the place of the button `Import images`; the dialog `New image asset`.
- `wishem/workbench/page-layout`: the image tabs of the left column; a pipeline entity has no tool tab and no place in the app bar line.
- `wishem/design-system/component-catalog`: the new components in the style guide.

## Impact

- `workbench-app`: the image tabs and their components, the menu, the dialog, the import for a stage, the collection of the views of the package, the style guide, a browser test.
- `image-pipeline`: the view of `File` in `stages/views/`.
- `docs/`: the designer guide, The package `image-pipeline` gets the dependencies `ui` and `renderer-react`, so the package dependency view changes. No container and no relationship changes.
