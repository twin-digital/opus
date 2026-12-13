---
issue: https://github.com/twin-digital/opus/issues/2333
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

`2332-image-pipeline-core` makes an image asset a pipeline, but a designer cannot see it. The inspector of an asset shows one picture and the field rows of its components. The owner decided the form of the asset view: a list of the stages with controls to add and remove, and a larger panel with the view of the selected stage (#2330). The owner also decided the menu actions that make an image asset.

## What Changes

- The inspector of an image asset of the product shows the asset view below the header: the size of the asset, the list of the stages, and the panel of the selected stage.
- The list of the stages shows the name, the state, and the number of outputs of each stage. It has `Add step` (a menu of the stage types), and the controls to remove, to move, and to turn a step off and on.
- The panel of a stage shows the status of its task with `Stop`, `Run again` when the stage is out of date and does not run by itself, its problem, then the view of the stage type, or a row for each setting, or a zero-state message, and then the pictures of the stage with the control to select its output.
- The stage types `File` and `Result` get views. They are files of the package and follow the rules of a project view.
- The button `Import images` of the assets section becomes the menu `Add image` with `Add image from file...` and `New image asset...`.
- A callout shows when the picture of the asset is not the result of its pipeline, with the two actions that correct it.
- A pipeline entity has no tab and no place in the app bar line.
- The workbench process gets the route `POST /@wishem/pipeline-bytes`, which copies the bytes of a hash from the product byte storage into the workbench byte storage for the page.
- The style guide shows each new component in each state.

The look of the asset view is a recommendation (question Q6 of the report of #2330). The design records the options.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/asset-view`: the asset view of the inspector, the list of the stages, the panel of a stage, the output control, and the views of `File` and `Result`.

### Modified Capabilities

- `wishem/workbench/product-panel`: the inspector of an image asset shows the asset view.
- `wishem/workbench/import`: the menu `Add image` takes the place of the button `Import images`; the dialog `New image asset`.
- `wishem/workbench/page-layout`: a pipeline entity has no tab and no place in the app bar line.
- `wishem/design-system/component-catalog`: the new components in the style guide.

## Impact

- `workbench-app`: the components of the asset view, the menu, the dialog, the route, the collection of the views of the package, the style guide, a browser test.
- `image-pipeline`: the views of `File` and `Result` in `stages/views/`.
- `docs/`: the designer guide, and the text of the architecture document for the new route. The package `image-pipeline` gets the dependencies `ui` and `renderer-react`, so the package dependency view changes. No container and no relationship changes.
