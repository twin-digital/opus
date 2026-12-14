---
issue: https://github.com/twin-digital/opus/issues/2335
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

A designer needs consistent pictures from text and reference pictures, and needs to refine a result with new instructions. The visual proof test of the owner showed that PixelLab can do this with a reference picture and with an edit by text. Today the agent builds a generator tool for each art slot, and no part of Wishem shows a price before a run or a total. The owner decided the controls, the refine, the references of two kinds, the cost rules, and that a stopped or failed job keeps its pictures (#2330).

## What Changes

- The stage type `Generate` comes with Wishem. It costs money, because its script has the secret `pixellab`: only an action of a person starts its run (the money gate of `2332`). Its settings are the prompt, the size, the number of pictures, the reference pictures, and the background. It calls PixelLab from its task with the secret `pixellab`.
- A run with selected results and instructions is a refine. The new pictures name the pictures that they come from.
- A reference picture is an item of an `image-list` setting that the sidecar names in `stage.references`. An item follows a pipeline component or a stage component (the note `follows`), or holds a fixed picture of this asset. A reference to a different image asset follows the pipeline component of that asset. The reconciler keeps an item that follows at the first picture of the output of its component. A reference that makes a loop is refused.
- The panel of a stage gets the reference control for each reference setting, and each picture shows what made it.
- A task with the option `partial` can give its result after a stop and after its time limit, so that a stopped run keeps the pictures that the service gave. A failed request keeps the earlier pictures of the run.
- The view of `Generate` shows the price before the run. Each picture holds its price. The head of the image tab shows the total of the asset, and the assets section shows the total of the project.
- The view of `Generate` gets `Generate more`, which adds one batch to the output. The mode "generate until" is planned for the milestone `[WSH] Image stages and image kinds`; this change proves the run model that it needs.
- The stage type `Asset` comes with Wishem: a source stage whose output is the current result of a different image asset. Its one reference names a pipeline component or a stage component, in the form of each reference.
- The menu `Add image` gets `Generate image...`.
- The agent gets the tool `setReferences`. `runStage` of a stage that costs money asks the designer first (from `2332`), and here the question gets the estimated price. `readPipeline` gives the costs.
- The topic `pixellab` gives the endpoints for a reference picture and for an edit by text. The fake image service answers these endpoints.
- The guide topics `generators` and `image-filters` are removed, with the option `--topic` of `call-tools.ts`. The text of `eachImage` moves into the topic `tasks`. This closes #1931.
- The workbench process gets the route `POST /@wishem/pipeline-bytes`, which copies the bytes of a picture of the product into the workbench byte storage for a plan of the page that names a copy.

This change is built after `2334-stage-types`: its Task 6 uses the tool `deriveStageType` and the test file of that change, and the two changes edit the same guide topics.

The request forms of the two new endpoints are **Unverified** until Task 6 records one real answer of each. The owner permitted the two paid calls.

This change is also built after the fix of #2318, which corrects the form of `image.base64` in the topic `pixellab` (owner, 2026-12-13).

## Capabilities

### New Capabilities

- `wishem/image-pipeline/generate-stage`: the stage type `Generate`: its settings, its requests, refine, progress, stop, and its view.
- `wishem/image-pipeline/picture-references`: a reference setting, the two kinds of reference, the follow rule, and the loop rule.
- `wishem/image-pipeline/cost`: the price before a run, the price of a picture, and the totals.

### Modified Capabilities

- `wishem/update/tasks`: the option `partial` of a task.
- `wishem/agent/tool-server`: the tool `setReferences`, the question of `runStage`, the costs of `readPipeline`.
- `wishem/agent/guide`: the topic `pixellab`, the topic `image-pipeline`, the removal of the topics `generators` and `image-filters`, and `eachImage` in the topic `tasks`.
- `wishem/workbench/start`: the removal of the option `--topic` of `call-tools.ts`.
- `wishem/image-generation/fake-image-service`: the endpoints of a reference picture, of an edit, and of a background job.
- `wishem/workbench/import`: the item `Generate image...` of the menu `Add image`.
- `wishem/design-system/component-catalog`: the new components in the style guide.

## Impact

- `image-pipeline`: `Generate` (script, sidecar, view, price helper), the reference rule of the reconciler, the action `setReferences`, the cost functions.
- `update` and `scripts`: the option `partial`.
- `agent`, `workbench-app`, `fake-image-service`: as listed.
- PixelLab is an external system that the architecture document already shows, with the relationship from the task process. No container, no store, and no package dependency changes.
